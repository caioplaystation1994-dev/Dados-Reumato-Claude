/**
 * Ponte entre a tela de agendamento de caiowandenkolk.com.br e a agenda
 * online da Clinovi.
 *
 * Por que existe: a agenda da Clinovi não manda os cabeçalhos CORS, então o
 * navegador do paciente não pode consultá-la a partir do site. Este script
 * roda no Google, consulta a Clinovi pelo servidor e devolve ao site só o que
 * ele precisa.
 *
 * Uso autorizado pela Clinovi por escrito em 7 de dezembro de 2026, com o
 * compromisso de avisarem antes de mudar estes endereços (SITE.md, seção 10).
 *
 * Nada é gravado aqui: nenhum dado do paciente fica neste script, numa
 * planilha ou em registro. Os dados passam direto para a Clinovi.
 *
 * Instalação: script.google.com → Novo projeto → colar este arquivo →
 * Implantar → Nova implantação → App da Web, "Executar como: eu",
 * "Quem pode acessar: qualquer pessoa". O endereço que terminar em /exec vai
 * para URL_AGENDA no site. Depois, no editor, escolher a função
 * instalarAcionador e clicar em Executar, uma vez só: ela agenda a busca dos
 * horários a cada 5 minutos. Ao alterar o script: Gerenciar implantações →
 * editar a existente → Nova versão (criar outra implantação muda o endereço).
 */

var CLINOVI = 'https://sites.clinovi.com.br/_api/embed';
var SITE = 'caiowandenkolk.com.br';
var UNIDADE = '1';
var FORMA = 'Particular';

// O site fala em "primeira" e "retorno"; a Clinovi espera os nomes dela.
var TIPOS = { primeira: '1ª Consulta', retorno: 'Retorno', seguimento: 'Seguimento' };

// Teto de agendamentos pelo site por hora, contra robôs e cliques repetidos.
var LIMITE_POR_HORA = 15;

// ---------------------------------------------------------------- consulta

// A Clinovi leva por volta de 12 segundos para responder cada consulta. Por
// isso os horários são buscados de antemão, a cada 5 minutos, por um
// acionador de tempo (rode instalarAcionador() uma vez), e o site recebe a
// cópia guardada na hora. Se a cópia faltar, busca na hora mesmo.
var VALIDADE = 30 * 60;   // segundos que a cópia guardada vale

/**
 * GET → { ok, em, tipos: { primeira|retorno|seguimento: { preco, dias: [{ data, horas: [{ inicio, fim }] }] } } }
 * GET ?tipo=primeira → só aquele tipo, no formato antigo { ok, preco, dias } (página de teste antiga).
 */
function doGet(e) {
  try {
    var texto = CacheService.getScriptCache().get('disp') || guardar();
    var chave = e && e.parameter && e.parameter.tipo;
    if (chave) {
      var r = JSON.parse(texto), t = r.tipos[chave];
      if (!t) { return responder({ ok: false, erro: 'tipo' }); }
      return responder({ ok: true, preco: t.preco, dias: t.dias, em: r.em });
    }
    return ContentService.createTextOutput(texto).setMimeType(ContentService.MimeType.JSON);
  } catch (erro) {
    return responder({ ok: false, erro: 'clinovi' });
  }
}

/**
 * Busca na Clinovi os três tipos de uma vez e guarda. Devolve o JSON.
 * As consultas vão em paralelo, em duas rodadas (datas, depois horários),
 * para caber folgado no limite de tempo do Google mesmo com a Clinovi lenta.
 */
function guardar() {
  var chaves = Object.keys(TIPOS);
  var precos = precosDosTipos();

  var respDatas = UrlFetchApp.fetchAll(chaves.map(function (k) {
    return { url: endereco({ act: 'datas', unidade: UNIDADE, tipo: TIPOS[k] }), muteHttpExceptions: true };
  }));
  var pedidos = [];
  chaves.forEach(function (k, i) {
    var r = JSON.parse(respDatas[i].getContentText());
    (r.option || []).forEach(function (html) {
      var m = String(html).match(/value='(\d{4}-\d{2}-\d{2})'/);
      if (m) { pedidos.push({ chave: k, data: m[1] }); }
    });
  });

  var respHoras = UrlFetchApp.fetchAll(pedidos.map(function (p) {
    return { url: endereco({ act: 'horarios', unidade: UNIDADE, tipo: TIPOS[p.chave], forma: FORMA, data: p.data }), muteHttpExceptions: true };
  }));
  var tipos = {};
  chaves.forEach(function (k) { tipos[k] = { preco: precos[TIPOS[k]] || '', dias: [] }; });
  pedidos.forEach(function (p, i) {
    var horas = horasLivres(JSON.parse(respHoras[i].getContentText()));
    // Datas que a Clinovi lista mas recusa (feriado, dia sem agenda) ficam de fora.
    if (horas.length) { tipos[p.chave].dias.push({ data: p.data, horas: horas }); }
  });

  var texto = JSON.stringify({ ok: true, em: new Date().toISOString(), tipos: tipos });
  CacheService.getScriptCache().put('disp', texto, VALIDADE);
  return texto;
}

/** Chamada pelo acionador a cada 5 minutos. */
function atualizarDisponibilidade() {
  guardar();
}

/** Rode uma vez, à mão, no editor do Apps Script. */
function instalarAcionador() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'atualizarDisponibilidade') { ScriptApp.deleteTrigger(t); }
  });
  ScriptApp.newTrigger('atualizarDisponibilidade').timeBased().everyMinutes(5).create();
  atualizarDisponibilidade();
}

/** { '1ª Consulta': '800,00', 'Retorno': '0,00', ... } */
function precosDosTipos() {
  var r = pedir({ act: 'tipo', unidade: UNIDADE });
  var precos = {};
  ((r.dados && r.dados.option) || []).forEach(function (o) {
    var m = String(o.option).match(/value='([^']*)'[^>]*>[^<]*-\s*([\d.]+,\d{2})\s*</);
    if (m) { precos[m[1]] = m[2]; }
  });
  return precos;
}

function horasLivres(r) {
  var d = r && r.dados;
  if (!d || !d.success || !d.agendamentos || !d.agendamentos[0]) { return []; }
  return (d.agendamentos[0].consultas || [])
    .filter(function (c) { return c.status === 'Livre'; })
    .map(function (c) { return { inicio: c.horarioInicial, fim: c.horarioFinal }; });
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

    if (!tipo || !/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^\d{2}:\d{2}$/.test(hora) ||
        nome.length < 5 || nome.indexOf(' ') === -1 || nome.length > 120 ||
        !/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(email) || email.length > 120 ||
        !/^\d{10,11}$/.test(celular) || !/^\d{4}-\d{2}-\d{2}$/.test(nascimento)) {
      console.log('Dados recusados pela validação do script');
      return responder({ ok: false, erro: 'dados' });
    }

    var cache = CacheService.getScriptCache();
    var contagem = Number(cache.get('agendamentos-hora') || 0);
    if (contagem >= LIMITE_POR_HORA) { return responder({ ok: false, erro: 'limite' }); }

    // Confere na hora se o horário ainda está livre: entre abrir a página e
    // enviar, outra pessoa pode ter marcado.
    var livres = horasLivres(pedir({ act: 'horarios', unidade: UNIDADE, tipo: tipo, forma: FORMA, data: data }));
    var escolhido = livres.filter(function (h) { return h.inicio === hora; })[0];
    if (!escolhido) { return responder({ ok: false, erro: 'ocupado' }); }

    var resposta = UrlFetchApp.fetch(endereco({}), {
      method: 'post',
      payload: {
        act: 'agendar',
        unidade: UNIDADE,
        tipo: tipo,
        forma: FORMA,
        data_consulta: data,
        hora_consulta: escolhido.inicio,
        hora_final: escolhido.fim,
        aniversario: nascimento,
        nome: nome,
        email: email,
        celular: mascaraClinovi(celular),
        telefone: '',
        observacao: ''
      },
      muteHttpExceptions: true
    });

    var bruto = resposta.getContentText();
    // Registro para diagnóstico, visível só em Execuções no Apps Script.
    // Só a resposta da Clinovi, cortada: os dados do paciente não entram.
    console.log('Clinovi respondeu HTTP ' + resposta.getResponseCode() + ': ' + bruto.slice(0, 300));
    var r = JSON.parse(bruto);
    if (r && r.dados && r.dados.success) {
      cache.put('agendamentos-hora', String(contagem + 1), 3600);
      tirarDaCopia(data, hora);
      return responder({ ok: true });
    }
    // A mensagem da Clinovi não contém dado do paciente; volta para o site mostrar.
    return responder({ ok: false, erro: 'recusado', mensagem: String((r && r.dados && r.dados.error) || '').slice(0, 200) });
  } catch (erro) {
    console.log('Falha no agendamento: ' + erro);
    return responder({ ok: false, erro: 'falha' });
  } finally {
    trava.releaseLock();
  }
}

// Tira o horário recém-marcado da cópia guardada, sem esperar o acionador.
// A agenda do médico é uma só: o horário sai dos três tipos.
function tirarDaCopia(data, hora) {
  var cache = CacheService.getScriptCache();
  var texto = cache.get('disp');
  if (!texto) { return; }
  var r = JSON.parse(texto);
  Object.keys(r.tipos).forEach(function (k) {
    r.tipos[k].dias = r.tipos[k].dias.map(function (d) {
      if (d.data === data) { d.horas = d.horas.filter(function (h) { return h.inicio !== hora; }); }
      return d;
    }).filter(function (d) { return d.horas.length; });
  });
  cache.put('disp', JSON.stringify(r), VALIDADE);
}

// O formulário da própria Clinovi formata o celular com a máscara
// (99)9999-99999; manda igual, para o cadastro sair como sai pela agenda deles.
function mascaraClinovi(digitos) {
  return '(' + digitos.slice(0, 2) + ')' + digitos.slice(2, 6) + '-' + digitos.slice(6);
}

// ---------------------------------------------------------------- utilidades

function endereco(params) {
  params.s = SITE;
  var partes = Object.keys(params).map(function (k) {
    return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
  });
  return CLINOVI + '?' + partes.join('&');
}

function pedir(params) {
  var resp = UrlFetchApp.fetch(endereco(params), { muteHttpExceptions: true });
  return JSON.parse(resp.getContentText());
}

function responder(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(ContentService.MimeType.JSON);
}

/** Rode à mão no editor para testar a consulta sem marcar nada. */
function testarConsulta() {
  Logger.log(guardar());
}
