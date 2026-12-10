/**
 * Agenda do site caiowandenkolk.com.br, guardada no Google Agenda da conta
 * do consultório. Substitui a ligação com a Clinovi (agenda-clinovi.gs).
 *
 * Como funciona
 *  - Os horários de atendimento ficam fixos aqui, em GRADE.
 *  - Qualquer evento na agenda "Consultório — Agendamentos" que encoste num
 *    horário o tira do site: consulta marcada pelo site, consulta marcada por
 *    telefone, férias, feriado, congresso. Para liberar, apague o evento.
 *  - O paciente marca pelo site; o programa cria o evento na hora, manda um
 *    e-mail ao paciente e outro à equipe, e um lembrete na véspera.
 *
 * Os dados do paciente (nome, nascimento, celular, e-mail) ficam só no evento
 * da agenda, nesta conta. São dados de saúde pela LGPD: a conta deve ter
 * verificação em duas etapas e a agenda só deve ser compartilhada com a equipe.
 *
 * Instalação (uma vez, na conta Google do consultório)
 *  1. script.google.com → Novo projeto → colar este arquivo.
 *  2. Configurações do projeto (engrenagem) → Fuso horário: (GMT-03:00) São Paulo.
 *  3. Preencher EMAIL_EQUIPE abaixo e salvar.
 *  4. No editor, escolher a função instalar e clicar em Executar. Ela cria a
 *     agenda, os feriados deste ano e do seguinte, o lembrete diário e o
 *     acionador mensal que lança os feriados dos anos seguintes, e pede as
 *     autorizações (Agenda e Gmail).
 *  5. Implantar → Nova implantação → App da Web, "Executar como: eu",
 *     "Quem pode acessar: qualquer pessoa". O endereço que terminar em /exec
 *     vai para URL_AGENDA no site.
 *  Ao alterar o script depois: Gerenciar implantações → editar a existente →
 *  Nova versão (criar outra implantação muda o endereço).
 */

// ---------------------------------------------------------------- ajustes

// Quem recebe o aviso de cada consulta marcada pelo site e as respostas dos pacientes.
var EMAIL_EQUIPE = 'contato@caiowandenkolk.com.br';

// Dia da semana (0 domingo … 6 sábado) → horas de início das consultas.
var GRADE = {
  2: [14, 15, 16, 17, 18, 19],   // terça, 14h às 20h
  4: [15, 16, 17, 18, 19]        // quinta, 15h às 20h
};
var DURACAO_MIN = 60;
var SEMANAS = 8;                 // quanto à frente o site mostra
var ANTECEDENCIA_HORAS = 4;      // não marca com menos que isso

var TIPOS = {
  primeira:   { nome: 'Primeira consulta' },
  retorno:    { nome: 'Retorno', semCusto: true },
  seguimento: { nome: 'Seguimento' }
};

var NOME_AGENDA = 'Consultório — Agendamentos';
var REMETENTE = 'Consultório Dr. Caio Wandenkolk';
var ENDERECO = 'Av. Paulista, 1048 — 18º andar — Bela Vista, São Paulo/SP';
var MAPA = 'https://www.google.com/maps/search/?api=1&query=Av.+Paulista%2C+1048%2C+Bela+Vista%2C+S%C3%A3o+Paulo+-+SP%2C+01310-100';
var WHATSAPP = '(11) 99455-8543';
var FUSO = 'America/Sao_Paulo';

// Teto de agendamentos pelo site por hora, contra robôs e cliques repetidos.
var LIMITE_POR_HORA = 15;

// ---------------------------------------------------------------- consulta

/**
 * GET → { ok, em, tipos: { primeira|retorno|seguimento: { dias: [{ data, horas: [{ inicio, fim }] }] } } }
 * Nenhum preço sai do script: o valor é combinado pelo WhatsApp, caso a caso.
 */
function doGet() {
  try {
    var cache = CacheService.getScriptCache();
    var texto = cache.get('disp');
    if (!texto) {
      var dias = diasLivres();
      var tipos = {};
      Object.keys(TIPOS).forEach(function (k) { tipos[k] = { dias: dias }; });
      texto = JSON.stringify({ ok: true, em: new Date().toISOString(), tipos: tipos });
      // Cópia curta: uma consulta lançada à mão na agenda some do site em até 1 minuto.
      cache.put('disp', texto, 60);
    }
    return ContentService.createTextOutput(texto).setMimeType(ContentService.MimeType.JSON);
  } catch (erro) {
    console.log('Falha ao ler a agenda: ' + erro);
    return responder({ ok: false, erro: 'agenda' });
  }
}

/** [{ data: 'AAAA-MM-DD', horas: [{ inicio: 'HH:MM', fim: 'HH:MM' }] }] */
function diasLivres() {
  var agora = new Date();
  var limite = new Date(agora.getTime() + ANTECEDENCIA_HORAS * 3600 * 1000);
  var fimJanela = new Date(agora.getTime() + SEMANAS * 7 * 86400 * 1000);
  var eventos = agenda().getEvents(agora, fimJanela);

  var dias = [];
  for (var t = agora.getTime(); t <= fimJanela.getTime(); t += 86400 * 1000) {
    var data = Utilities.formatDate(new Date(t), FUSO, 'yyyy-MM-dd');
    var horas = (GRADE[diaDaSemana(data)] || []).map(function (h) {
      return { inicio: dois(h) + ':00', fim: horaFinal(h) };
    }).filter(function (h) {
      var ini = momento(data, h.inicio), fim = momento(data, h.fim);
      return ini >= limite && !ocupado(eventos, ini, fim);
    });
    if (horas.length) { dias.push({ data: data, horas: horas }); }
  }
  return dias;
}

function ocupado(eventos, ini, fim) {
  return eventos.some(function (ev) {
    var a = ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime();
    var b = ev.isAllDayEvent() ? ev.getAllDayEndDate() : ev.getEndTime();
    return a < fim && b > ini;
  });
}

// ---------------------------------------------------------------- agendamento

/** POST (text/plain, JSON) { tipo, data, hora, nome, email, celular, nascimento } → { ok, erro? } */
function doPost(e) {
  var trava = LockService.getScriptLock();
  try { trava.waitLock(20000); } catch (erro) { return responder({ ok: false, erro: 'ocupado' }); }

  try {
    var d = JSON.parse(e.postData.contents);

    // Campo invisível do formulário: se veio preenchido, é robô. Finge sucesso.
    if (d.website) { return responder({ ok: true }); }

    var tipo = TIPOS[d.tipo];
    var data = String(d.data || '');
    var hora = String(d.hora || '');
    var nome = String(d.nome || '').trim().replace(/\s+/g, ' ');
    var email = String(d.email || '').trim();
    var celular = String(d.celular || '').replace(/\D/g, '');
    var nascimento = String(d.nascimento || '');

    if (!tipo || !/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^\d{2}:00$/.test(hora) ||
        nome.length < 5 || nome.indexOf(' ') === -1 || nome.length > 120 ||
        !/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(email) || email.length > 120 ||
        !/^\d{10,11}$/.test(celular) || !/^\d{4}-\d{2}-\d{2}$/.test(nascimento)) {
      return responder({ ok: false, erro: 'dados' });
    }

    var cache = CacheService.getScriptCache();
    var contagem = Number(cache.get('agendamentos-hora') || 0);
    if (contagem >= LIMITE_POR_HORA) { return responder({ ok: false, erro: 'limite' }); }

    // O horário precisa estar na grade, respeitar a antecedência e estar livre agora.
    var h = Number(hora.slice(0, 2));
    var ini = momento(data, hora), fim = momento(data, horaFinal(h));
    var naGrade = (GRADE[diaDaSemana(data)] || []).indexOf(h) !== -1;
    var cedoDemais = ini < new Date(Date.now() + ANTECEDENCIA_HORAS * 3600 * 1000);
    if (!naGrade || cedoDemais || ocupado(agenda().getEvents(ini, fim), ini, fim)) {
      return responder({ ok: false, erro: 'ocupado' });
    }

    var nasc = nascimento.split('-').reverse().join('/');
    var cel = formatarCelular(celular);
    var ev = agenda().createEvent(tipo.nome + ' — ' + nome, ini, fim, {
      location: ENDERECO,
      description: [
        'Tipo: ' + tipo.nome + (tipo.semCusto ? ' (sem custo)' : ' (particular)'),
        'Nome: ' + nome,
        'Nascimento: ' + nasc,
        'Celular: ' + cel,
        'E-mail: ' + email,
        '',
        'Marcado pelo site em ' + Utilities.formatDate(new Date(), FUSO, "dd/MM/yyyy 'às' HH:mm") + '.',
        'Para cancelar, apague este evento: o horário volta ao site.'
      ].join('\n')
    });
    ev.setTag('origem', 'site');
    ev.setTag('email', email);
    ev.setTag('nome', nome);
    ev.setTag('tipo', d.tipo);

    cache.put('agendamentos-hora', String(contagem + 1), 3600);
    cache.remove('disp');

    // Os e-mails não podem desfazer a marcação: se falharem, fica o registro.
    try { avisarPaciente(nome, email, tipo, ini); } catch (erro) { console.log('E-mail ao paciente falhou: ' + erro); }
    try { avisarEquipe(nome, nasc, cel, email, tipo, ini); } catch (erro) { console.log('E-mail à equipe falhou: ' + erro); }

    return responder({ ok: true });
  } catch (erro) {
    console.log('Falha no agendamento: ' + erro);
    return responder({ ok: false, erro: 'falha' });
  } finally {
    trava.releaseLock();
  }
}

// ---------------------------------------------------------------- e-mails

function avisarPaciente(nome, email, tipo, ini) {
  var quando = quandoPorExtenso(ini);
  MailApp.sendEmail({
    to: email,
    name: REMETENTE,
    replyTo: EMAIL_EQUIPE || undefined,
    subject: 'Consulta marcada: ' + quando,
    body: [
      'Olá, ' + nome.split(' ')[0] + '.',
      '',
      'Sua consulta com o Dr. Caio Wandenkolk, reumatologista, está marcada:',
      '',
      tipo.nome + (tipo.semCusto ? ' (sem custo)' : ' (particular)'),
      quando,
      ENDERECO,
      'Como chegar: ' + MAPA,
      '',
      // Sem preço por escrito: a equipe informa o valor, caso a caso.
      tipo.semCusto ? null : 'O valor da consulta será informado pela nossa equipe por WhatsApp antes da data.',
      tipo.semCusto ? null : '',
      'Chegue 15 minutos antes.',
      'Leve seus exames e a lista dos remédios que usa.',
      'Na véspera, você recebe um lembrete por e-mail.',
      '',
      'Para remarcar ou cancelar, fale pelo WhatsApp ' + WHATSAPP + '.',
      '',
      REMETENTE
    ].filter(function (l) { return l !== null; }).join('\n')
  });
}

function avisarEquipe(nome, nasc, cel, email, tipo, ini) {
  if (!EMAIL_EQUIPE) { return; }
  MailApp.sendEmail({
    to: EMAIL_EQUIPE,
    name: 'Agenda do site',
    subject: 'Nova consulta pelo site: ' + tipo.nome + ', ' + quandoPorExtenso(ini),
    body: [
      tipo.nome + ', ' + quandoPorExtenso(ini),
      '',
      'Nome: ' + nome,
      'Nascimento: ' + nasc,
      'Celular: ' + cel,
      'E-mail: ' + email,
      '',
      'Já está na agenda "' + NOME_AGENDA + '".'
    ].join('\n')
  });
}

/** Chamada pelo acionador todo dia de manhã: lembra quem tem consulta amanhã. */
function enviarLembretes() {
  var amanha = Utilities.formatDate(new Date(Date.now() + 86400 * 1000), FUSO, 'yyyy-MM-dd');
  var eventos = agenda().getEvents(momento(amanha, '00:00'), momento(amanha, '23:59'));
  eventos.forEach(function (ev) {
    if (ev.getTag('origem') !== 'site' || ev.getTag('lembrete') === 'enviado' || !ev.getTag('email')) { return; }
    try {
      MailApp.sendEmail({
        to: ev.getTag('email'),
        name: REMETENTE,
        replyTo: EMAIL_EQUIPE || undefined,
        subject: 'Lembrete: sua consulta é amanhã, ' + quandoPorExtenso(ev.getStartTime()),
        body: [
          'Olá, ' + String(ev.getTag('nome') || '').split(' ')[0] + '.',
          '',
          'Lembrando da sua consulta com o Dr. Caio Wandenkolk amanhã:',
          '',
          quandoPorExtenso(ev.getStartTime()),
          ENDERECO,
          'Como chegar: ' + MAPA,
          '',
          'Chegue 15 minutos antes.',
          'Se não puder vir, avise pelo WhatsApp ' + WHATSAPP + ', para o horário ficar livre para outra pessoa.',
          '',
          REMETENTE
        ].join('\n')
      });
      ev.setTag('lembrete', 'enviado');
    } catch (erro) {
      console.log('Lembrete falhou: ' + erro);
    }
  });
}

// ---------------------------------------------------------------- instalação

/** Rode uma vez, à mão, no editor. Pode rodar de novo sem duplicar nada. */
function instalar() {
  var ag = agenda();
  lancarFeriados();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'enviarLembretes' || f === 'lancarFeriados') { ScriptApp.deleteTrigger(t); }
  });
  ScriptApp.newTrigger('enviarLembretes').timeBased().everyDays(1).atHour(9).inTimezone(FUSO).create();
  ScriptApp.newTrigger('lancarFeriados').timeBased().onMonthDay(1).atHour(6).inTimezone(FUSO).create();
  Logger.log('Pronto. Agenda: ' + ag.getName() + '. Dias livres agora: ' + diasLivres().length);
}

// ---------------------------------------------------------------- feriados

/**
 * Feriados nacionais e de São Paulo, mais as vésperas de Natal e Ano Novo,
 * como eventos de dia inteiro. Roda no dia 1º de cada mês e lança o ano
 * corrente e o seguinte; cada ano é lançado uma única vez e fica anotado, de
 * modo que apagar um feriado (para atender nele) não o faz voltar.
 *
 * Feriado criado ou mudado por lei nova não entra sozinho: acrescente-o em
 * feriadosDoAno e apague a anotação do ano em Configurações do projeto →
 * Propriedades do script (feriados-AAAA) para ele ser lançado de novo; os
 * que já existem não se duplicam.
 */
function lancarFeriados() {
  var ag = agenda();
  var props = PropertiesService.getScriptProperties();
  marcarAnosLancadosAMao(ag, props);
  var hoje = Utilities.formatDate(new Date(), FUSO, 'yyyy-MM-dd');
  var ano = Number(hoje.slice(0, 4));
  [ano, ano + 1].forEach(function (a) {
    if (props.getProperty('feriados-' + a)) { return; }
    feriadosDoAno(a).forEach(function (f) {
      if (f[0] < hoje) { return; }
      var dia = momento(f[0], '12:00');
      var titulo = 'Feriado: ' + f[1];
      var jaTem = ag.getEventsForDay(dia).some(function (ev) { return ev.getTitle() === titulo; });
      if (!jaTem) { ag.createAllDayEvent(titulo, dia); }
    });
    props.setProperty('feriados-' + a, 'lançado');
  });
}

/** [['AAAA-MM-DD', nome], ...] do ano, em ordem de data. */
function feriadosDoAno(ano) {
  var pascoa = domingoDePascoa(ano);
  function fixo(mes, dia) { return ano + '-' + dois(mes) + '-' + dois(dia); }
  function movel(dias) {
    var d = new Date(Date.UTC(ano, pascoa[0] - 1, pascoa[1] + dias));
    return d.toISOString().slice(0, 10);
  }
  return [
    [fixo(1, 1), 'Ano Novo'],
    [fixo(1, 25), 'Aniversário de São Paulo'],
    [movel(-48), 'Carnaval'], [movel(-47), 'Carnaval'],
    [movel(-2), 'Sexta-feira Santa'],
    [fixo(4, 21), 'Tiradentes'],
    [fixo(5, 1), 'Dia do Trabalho'],
    [movel(60), 'Corpus Christi'],
    [fixo(7, 9), 'Revolução Constitucionalista'],
    [fixo(9, 7), 'Independência'],
    [fixo(10, 12), 'Nossa Senhora Aparecida'],
    [fixo(11, 2), 'Finados'],
    [fixo(11, 15), 'Proclamação da República'],
    [fixo(11, 20), 'Consciência Negra'],
    [fixo(12, 24), 'Véspera de Natal'],
    [fixo(12, 25), 'Natal'],
    [fixo(12, 31), 'Véspera de Ano Novo']
  ].sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
}

/** [mês, dia] do domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
function domingoDePascoa(ano) {
  var a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  var d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  var g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  var m = Math.floor((a + 11 * h + 22 * l) / 451);
  return [Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1];
}

/**
 * Até dezembro de 2026 os feriados de 2026 e 2027 eram lançados por uma lista
 * fixa. Se a agenda já os tem, anota esses anos como lançados, para não
 * recriar algum que tenha sido apagado de propósito.
 */
function marcarAnosLancadosAMao(ag, props) {
  if (props.getProperty('feriados-2027')) { return; }
  var natal = ag.getEventsForDay(momento('2027-12-25', '12:00'));
  if (natal.some(function (ev) { return ev.getTitle() === 'Feriado: Natal'; })) {
    props.setProperty('feriados-2026', 'lançado');
    props.setProperty('feriados-2027', 'lançado');
  }
}

// ---------------------------------------------------------------- utilidades

function agenda() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('agenda');
  var ag = id && CalendarApp.getCalendarById(id);
  if (!ag) {
    ag = CalendarApp.createCalendar(NOME_AGENDA, { timeZone: FUSO });
    props.setProperty('agenda', ag.getId());
  }
  return ag;
}

/** 'AAAA-MM-DD' e 'HH:MM' em São Paulo → Date. O Brasil não tem horário de verão desde 2019. */
function momento(data, hora) {
  return new Date(data + 'T' + hora + ':00-03:00');
}

function diaDaSemana(data) {
  return momento(data, '12:00').getUTCDay();
}

function horaFinal(h) {
  var minutos = h * 60 + DURACAO_MIN;
  return dois(Math.floor(minutos / 60)) + ':' + dois(minutos % 60);
}

function dois(n) { return (n < 10 ? '0' : '') + n; }

function formatarCelular(d) {
  return '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4);
}

var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "Terça, 15 de dezembro, às 15h" */
function quandoPorExtenso(dt) {
  var p = Utilities.formatDate(dt, FUSO, 'yyyy-M-d-H-mm').split('-');
  var dia = DIAS[diaDaSemana(Utilities.formatDate(dt, FUSO, 'yyyy-MM-dd'))];
  return dia.charAt(0).toUpperCase() + dia.slice(1) + ', ' + p[2] + ' de ' + MESES[Number(p[1]) - 1] +
    ', às ' + p[3] + 'h' + (p[4] === '00' ? '' : p[4]);
}

function responder(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(ContentService.MimeType.JSON);
}

/** Rode à mão no editor para ver os dias livres sem marcar nada. */
function testarConsulta() {
  Logger.log(JSON.stringify(diasLivres()));
}
