/**
 * Recebe os pedidos de agendamento feitos em caiowandenkolk.com.br/#agendar
 * e grava numa planilha do Google, avisando por e-mail a cada pedido novo.
 *
 * Nada sai da conta Google do consultório: não há serviço de terceiro
 * no caminho entre o site e a planilha.
 *
 * Duas abas, de propósito:
 *   Pedidos      — dados completos, inclusive nome e telefone. Uso interno.
 *   Estatísticas — sem nome e sem telefone. Pode ser compartilhada à vontade.
 *
 * Instalação: ver as instruções que acompanham este arquivo.
 */

// Para onde vai o aviso de pedido novo.
var AVISAR = 'contato@caiowandenkolk.com.br';

// Só aceita pedidos vindos do site. Evita que o endereço seja usado por terceiros.
var ORIGEM_ESPERADA = 'https://caiowandenkolk.com.br';

var COLUNAS_PEDIDOS = ['Recebido em', 'Nome', 'Telefone', 'WhatsApp', 'Tipo', 'Data desejada', 'Hora desejada', 'Origem', 'Repetido', 'Situação', 'Observações'];
var COLUNAS_ESTATISTICAS = ['Recebido em', 'Dia da semana', 'Hora', 'Tipo', 'Data desejada', 'Hora desejada', 'Origem'];

function doPost(e) {
  var trava = LockService.getScriptLock();
  try {
    trava.waitLock(20000);
  } catch (erro) {
    return responder({ ok: false, erro: 'ocupado' });
  }

  try {
    var d = JSON.parse(e.postData.contents);

    var nome = String(d.nome || '').trim();
    var telefone = String(d.telefone || '').trim();
    if (nome.length < 3 || telefone.replace(/\D/g, '').length < 10) {
      return responder({ ok: false, erro: 'dados incompletos' });
    }
    // Campo de texto livre não existe no formulário: se aparecer, é robô.
    if (d.mensagem || d.website) {
      return responder({ ok: true });
    }

    var agora = new Date();
    var fuso = 'America/Sao_Paulo';
    var limite = function (t, n) { return String(t || '').trim().slice(0, n); };

    var digitos = telefone.replace(/\D/g, '');
    var linkZap = 'https://wa.me/55' + digitos;
    var pedidos = aba('Pedidos', COLUNAS_PEDIDOS);
    var repetido = jaPediu(pedidos, digitos) ? 'Sim' : '';

    pedidos.appendRow([
      agora,                       // data de verdade, não texto: ordena e filtra
      limite(nome, 120),
      limite(telefone, 40),
      linkZap,
      limite(d.tipo, 60),
      limite(d.data, 60),
      limite(d.hora, 60),
      limite(d.origem, 60) || '—',
      repetido,
      'Novo',
      ''
    ]);
    formatar(pedidos);

    aba('Estatísticas', COLUNAS_ESTATISTICAS).appendRow([
      Utilities.formatDate(agora, fuso, 'dd/MM/yyyy'),
      ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'][Number(Utilities.formatDate(agora, fuso, 'u')) % 7],
      Utilities.formatDate(agora, fuso, 'HH') + 'h',
      limite(d.tipo, 60),
      limite(d.data, 60),
      limite(d.hora, 60),
      limite(d.origem, 60) || '—'
    ]);

    MailApp.sendEmail({
      to: AVISAR,
      subject: (repetido ? 'Pedido repetido — ' : 'Novo pedido de agendamento — ') + nome,
      body: [
        'Chegou um pedido de agendamento pelo site.',
        '',
        'Nome: ' + nome,
        'Telefone: ' + telefone,
        'Tipo: ' + (d.tipo || '—'),
        'Horário desejado: ' + (d.data || '—') + (d.hora && d.hora !== '—' ? ', às ' + d.hora : ''),
        'Origem: ' + (d.origem || '—'),
        'Recebido em: ' + Utilities.formatDate(agora, fuso, "dd/MM/yyyy 'às' HH:mm"),
        repetido ? 'ATENÇÃO: este telefone já pediu agendamento antes.' : '',
        '',
        'Responder no WhatsApp: ' + linkZap,
        'Planilha: ' + SpreadsheetApp.getActive().getUrl()
      ].join('\n')
    });

    return responder({ ok: true });

  } catch (erro) {
    console.error(erro);
    return responder({ ok: false, erro: 'falha' });
  } finally {
    trava.releaseLock();
  }
}

/** Cria a aba com o cabeçalho, se ainda não existir. */
function aba(nome, colunas) {
  var ss = SpreadsheetApp.getActive();
  var a = ss.getSheetByName(nome);
  if (!a) {
    a = ss.insertSheet(nome);
    a.appendRow(colunas);
    a.getRange(1, 1, 1, colunas.length).setFontWeight('bold');
    a.setFrozenRows(1);
  }
  return a;
}

/** Telefone que já apareceu antes — provável reenvio ou paciente insistindo. */
function jaPediu(aba, digitos) {
  if (aba.getLastRow() < 2) { return false; }
  var col = aba.getRange(2, 3, aba.getLastRow() - 1, 1).getValues();
  return col.some(function (l) { return String(l[0]).replace(/\D/g, '') === digitos; });
}

/**
 * Deixa a aba utilizável: data legível, larguras, e a coluna Situação como
 * lista suspensa — assim o estado é um clique, e lembrarPendentes consegue
 * confiar no que está escrito ali.
 */
function formatar(aba) {
  aba.getRange(2, 1, Math.max(aba.getLastRow() - 1, 1), 1)
     .setNumberFormat('dd/MM/yyyy HH:mm');

  var situacao = aba.getRange(2, 10, Math.max(aba.getLastRow() - 1, 1), 1);
  situacao.setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(['Novo', 'Em contato', 'Agendado', 'Não deu certo'], true)
      .setAllowInvalid(false)
      .build()
  );

  [150, 220, 140, 190, 150, 150, 150, 200, 90, 130, 260]
    .forEach(function (px, i) { aba.setColumnWidth(i + 1, px); });
}

function responder(objeto) {
  return ContentService
    .createTextOutput(JSON.stringify(objeto))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * OPCIONAL — avisa sobre pedidos que seguem como "Novo" há mais de 48 horas.
 * Para ativar: Acionadores → Adicionar acionador → lembrarPendentes,
 * baseado em tempo, diariamente, de manhã.
 */
function lembrarPendentes() {
  var a = SpreadsheetApp.getActive().getSheetByName('Pedidos');
  if (!a || a.getLastRow() < 2) { return; }

  var linhas = a.getRange(2, 1, a.getLastRow() - 1, COLUNAS_PEDIDOS.length).getValues();
  var corte = Date.now() - 48 * 60 * 60 * 1000;
  var parados = [];

  linhas.forEach(function (l) {
    if (String(l[9]).trim().toLowerCase() !== 'novo') { return; }
    var quando = l[0] instanceof Date ? l[0] : new Date(l[0]);
    if (isNaN(quando.getTime()) || quando.getTime() >= corte) { return; }
    parados.push('• ' + l[1] + ' — ' + l[2] + '  ' + l[3]);
  });

  if (!parados.length) { return; }

  MailApp.sendEmail({
    to: AVISAR,
    subject: parados.length + ' pedido(s) de agendamento sem resposta há mais de 48h',
    body: 'Seguem marcados como "Novo" na planilha:\n\n' + parados.join('\n') +
          '\n\nPlanilha: ' + SpreadsheetApp.getActive().getUrl()
  });
}
