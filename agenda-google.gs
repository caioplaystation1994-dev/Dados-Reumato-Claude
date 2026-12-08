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
 *     agenda, os feriados até o fim de 2027 e o lembrete diário, e pede as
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
  primeira:   { nome: 'Primeira consulta', preco: '800,00' },
  retorno:    { nome: 'Retorno',           preco: '0,00' },
  seguimento: { nome: 'Seguimento',        preco: '800,00' }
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
 * GET → { ok, em, tipos: { primeira|retorno|seguimento: { preco, dias: [{ data, horas: [{ inicio, fim }] }] } } }
 * O mesmo formato que a página já usava com a Clinovi.
 */
function doGet() {
  try {
    var cache = CacheService.getScriptCache();
    var texto = cache.get('disp');
    if (!texto) {
      var dias = diasLivres();
      var tipos = {};
      Object.keys(TIPOS).forEach(function (k) { tipos[k] = { preco: TIPOS[k].preco, dias: dias }; });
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
        'Tipo: ' + tipo.nome + (tipo.preco === '0,00' ? ' (sem custo)' : ' (R$ ' + tipo.preco + ')'),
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
      tipo.nome + (tipo.preco === '0,00' ? ' (sem custo)' : ' (particular, R$ ' + tipo.preco.replace(',00', '') + ')'),
      quando,
      ENDERECO,
      'Como chegar: ' + MAPA,
      '',
      'Chegue 15 minutos antes.',
      'Leve seus exames e a lista dos remédios que usa.',
      'Na véspera, você recebe um lembrete por e-mail.',
      '',
      'Para remarcar ou cancelar, fale pelo WhatsApp ' + WHATSAPP + '.',
      '',
      REMETENTE
    ].join('\n')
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
  criarFeriados(ag);
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'enviarLembretes') { ScriptApp.deleteTrigger(t); }
  });
  ScriptApp.newTrigger('enviarLembretes').timeBased().everyDays(1).atHour(9).inTimezone(FUSO).create();
  Logger.log('Pronto. Agenda: ' + ag.getName() + '. Dias livres agora: ' + diasLivres().length);
}

// Feriados nacionais e de São Paulo até o fim de 2027, como eventos de dia
// inteiro. Para atender num deles, apague o evento.
var FERIADOS = [
  ['2026-12-24', 'Véspera de Natal'], ['2026-12-25', 'Natal'],
  ['2026-12-31', 'Véspera de Ano Novo'], ['2027-01-01', 'Ano Novo'],
  ['2027-01-25', 'Aniversário de São Paulo'],
  ['2027-02-08', 'Carnaval'], ['2027-02-09', 'Carnaval'],
  ['2027-03-26', 'Sexta-feira Santa'], ['2027-04-21', 'Tiradentes'],
  ['2027-05-01', 'Dia do Trabalho'], ['2027-05-27', 'Corpus Christi'],
  ['2027-07-09', 'Revolução Constitucionalista'], ['2027-09-07', 'Independência'],
  ['2027-10-12', 'Nossa Senhora Aparecida'], ['2027-11-02', 'Finados'],
  ['2027-11-15', 'Proclamação da República'], ['2027-11-20', 'Consciência Negra'],
  ['2027-12-24', 'Véspera de Natal'], ['2027-12-25', 'Natal'],
  ['2027-12-31', 'Véspera de Ano Novo']
];

function criarFeriados(ag) {
  FERIADOS.forEach(function (f) {
    var dia = momento(f[0], '12:00');
    var titulo = 'Feriado: ' + f[1];
    var jaTem = ag.getEventsForDay(dia).some(function (ev) { return ev.getTitle() === titulo; });
    if (!jaTem) { ag.createAllDayEvent(titulo, dia); }
  });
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
