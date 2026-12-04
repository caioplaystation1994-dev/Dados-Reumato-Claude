/* Interações do site: menu mobile, sombra do cabeçalho, revelação ao rolar e ano do rodapé. */
(function () {
  'use strict';

  // Menu mobile
  var botao = document.querySelector('.menu-botao');
  var nav = document.querySelector('.nav');

  if (botao && nav) {
    botao.addEventListener('click', function () {
      var aberto = nav.classList.toggle('aberto');
      botao.setAttribute('aria-expanded', String(aberto));
    });

    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') {
        nav.classList.remove('aberto');
        botao.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('aberto')) {
        nav.classList.remove('aberto');
        botao.setAttribute('aria-expanded', 'false');
        botao.focus();
      }
    });
  }

  // Sombra do cabeçalho ao rolar
  var cabecalho = document.querySelector('.cabecalho');
  if (cabecalho) {
    var aoRolar = function () {
      cabecalho.classList.toggle('rolado', window.scrollY > 8);
    };
    aoRolar();
    window.addEventListener('scroll', aoRolar, { passive: true });
  }

  // Revelação suave dos blocos ao entrar na tela
  var alvos = document.querySelectorAll('.revelar');
  if (alvos.length) {
    if ('IntersectionObserver' in window) {
      var observador = new IntersectionObserver(function (entradas) {
        entradas.forEach(function (entrada) {
          if (entrada.isIntersecting) {
            entrada.target.classList.add('visivel');
            observador.unobserve(entrada.target);
          }
        });
      }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });

      alvos.forEach(function (alvo) { observador.observe(alvo); });
    } else {
      alvos.forEach(function (alvo) { alvo.classList.add('visivel'); });
    }
  }

  // Voltar ao topo: aparece depois que a abertura sai da tela
  var aoTopo = document.querySelector('.ao-topo');
  if (aoTopo) {
    var alternar = function () { aoTopo.hidden = window.scrollY < 700; };
    alternar();
    window.addEventListener('scroll', alternar, { passive: true });
    aoTopo.addEventListener('click', function () {
      var suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: suave ? 'smooth' : 'auto' });
      var primeiro = document.querySelector('.pular');
      if (primeiro) primeiro.focus({ preventScroll: true });
    });
  }

  // Pedido de agendamento.
  //
  // Enquanto URL_PEDIDOS estiver vazio, o formulário abre o WhatsApp do
  // consultório com a mensagem montada — o comportamento original.
  // Preenchido com o endereço do Apps Script, o pedido passa a ser enviado
  // na própria página: o paciente não sai do site, e a linha cai na planilha.
  var ZAP_CONSULTORIO = '5511994558543';
  var URL_PEDIDOS = 'https://script.google.com/macros/s/AKfycbxSHZ_BLCG5YI_p2uAcNdSiZL0P986g5ReeJ8A5hD8Tzs3jhOO9jnpNEZzr_Kp78AAU/exec';

  // Dias de atendimento e seus horários. A consulta dura cerca de uma hora,
  // então cada horário é um começo possível.
  var ATENDIMENTO = {
    2: { nome: 'Terça',  horas: ['14h', '15h', '16h', '17h', '18h', '19h'] },
    4: { nome: 'Quinta', horas: ['15h', '16h', '17h', '18h', '19h'] }
  };

  // Datas em que NÃO há atendimento — feriados, férias, congressos.
  // Formato AAAA-MM-DD. Mantenha atualizado: sem isto o site oferece
  // alegremente um horário em que o consultório está fechado.
  var BLOQUEIOS = ['2026-12-24', '2026-12-31'];

  var QUANTOS_DIAS = 4;   // quantas datas oferecer adiante
  var MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho',
               'agosto','setembro','outubro','novembro','dezembro'];

  function proximasDatas() {
    var datas = [];
    var d = new Date();
    d.setHours(0, 0, 0, 0);
    for (var i = 1; i <= 60 && datas.length < QUANTOS_DIAS; i++) {
      d.setDate(d.getDate() + 1);
      var dia = ATENDIMENTO[d.getDay()];
      if (!dia) { continue; }
      var iso = d.getFullYear() + '-' +
                String(d.getMonth() + 1).padStart(2, '0') + '-' +
                String(d.getDate()).padStart(2, '0');
      if (BLOQUEIOS.indexOf(iso) !== -1) { continue; }
      datas.push({ iso: iso, nome: dia.nome, horas: dia.horas,
                   rotulo: dia.nome + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()] });
    }
    return datas;
  }

  function opcao(grupo, valor, titulo, detalhe, marcada) {
    var l = document.createElement('label');
    l.className = 'opcao';
    l.innerHTML = '<input type="radio" name="' + grupo + '" value="' + valor + '"' +
                  (marcada ? ' checked' : '') + '>' +
                  '<span class="opcao__titulo"></span>' +
                  (detalhe ? '<span class="opcao__detalhe"></span>' : '');
    l.querySelector('.opcao__titulo').textContent = titulo;
    if (detalhe) { l.querySelector('.opcao__detalhe').textContent = detalhe; }
    return l;
  }

  function montarHorarios() {
    var caixaDias = document.getElementById('ag-dias');
    var caixaHoras = document.getElementById('ag-horas');
    if (!caixaDias) { return null; }

    var datas = proximasDatas();

    datas.forEach(function (dt, i) {
      caixaDias.appendChild(opcao('dia', dt.iso, dt.rotulo, '', i === 0));
    });

    var desenharHoras = function (animar) {
      var escolhido = caixaDias.querySelector('input:checked').value;
      caixaHoras.innerHTML = '';
      var titulo = document.getElementById('ag-painel-titulo');
      var dt = datas.filter(function (x) { return x.iso === escolhido; })[0];
      titulo.textContent = 'Horários de ' + dt.rotulo.toLowerCase();
      dt.horas.forEach(function (h) { caixaHoras.appendChild(opcao('hora', h, h, '', false)); });
      if (animar) {
        var painel = document.getElementById('ag-painel');
        painel.classList.remove('painel--trocou');
        void painel.offsetWidth;          // reinicia a animação
        painel.classList.add('painel--trocou');
      }
    };

    caixaDias.addEventListener('change', function () { desenharHoras(true); });
    desenharHoras(false);

    return function escolha() {
      var dia = caixaDias.querySelector('input:checked');
      var hora = caixaHoras.querySelector('input:checked');
      if (!hora) { return null; }
      var dt = datas.filter(function (x) { return x.iso === dia.value; })[0];
      return { dataISO: dt.iso, data: dt.rotulo, hora: hora.value };
    };
  }

  // Telefone escrito como no Brasil, enquanto a pessoa digita:
  // 11973203905 vira (11) 97320-3905, e 1133821525 vira (11) 3382-1525.
  function formatarTelefone(valor) {
    var d = valor.replace(/\D/g, '');
    // colado com o código do país — 5511973203905
    if (d.length > 11 && d.slice(0, 2) === '55') { d = d.slice(2); }
    d = d.slice(0, 11);
    if (!d) { return ''; }
    if (d.length <= 2) { return '(' + d; }
    var resto = d.slice(2);
    if (!resto) { return '(' + d.slice(0, 2) + ') '; }
    if (resto.length <= 4) { return '(' + d.slice(0, 2) + ') ' + resto; }
    // nove dígitos é celular; oito, fixo
    var corte = resto.length > 8 ? 5 : 4;
    return '(' + d.slice(0, 2) + ') ' + resto.slice(0, corte) + '-' + resto.slice(corte);
  }

  // Reescrever o campo joga o cursor para o fim. Para quem edita no meio,
  // o cursor é devolvido depois da mesma quantidade de dígitos que tinha antes.
  function aplicarMascara(campo) {
    var digitosAntes = campo.value.slice(0, campo.selectionStart).replace(/\D/g, '').length;
    var formatado = formatarTelefone(campo.value);
    if (formatado === campo.value) { return; }
    campo.value = formatado;
    var pos = 0, contados = 0;
    while (pos < formatado.length && contados < digitosAntes) {
      if (/\d/.test(formatado[pos])) { contados++; }
      pos++;
    }
    // não gruda no separador que vem logo depois do dígito
    while (pos < formatado.length && !/[\d]/.test(formatado[pos]) && contados === digitosAntes) { pos++; }
    campo.setSelectionRange(pos, pos);
  }

  var form = document.getElementById('form-agendar');
  if (form) {
    var escolhaHorario = montarHorarios();
    var erro = document.getElementById('ag-erro');
    var feito = document.getElementById('ag-feito');
    var botao = form.querySelector('.agendar__enviar');
    var rotulo = form.querySelector('[data-rotulo-envio]');
    var alternativa = document.getElementById('ag-alternativa');
    var naPagina = URL_PEDIDOS !== '';

    if (naPagina) {
      rotulo.textContent = 'Enviar pedido';
      botao.querySelector('svg').remove();
      alternativa.hidden = false;
      document.getElementById('ag-intro').textContent =
        'O pedido chega direto ao consultório, e o contato é feito para confirmar a data e o horário disponíveis.';
      document.getElementById('ag-nota').innerHTML =
        'Este formulário envia um <strong>pedido</strong>, não confirma horário. A equipe entra em contato para confirmar, e a consulta é reconfirmada <strong>na véspera</strong>.';
    }

    var mostrarErro = function (texto, campo) {
      erro.textContent = texto;
      erro.hidden = false;
      if (campo) { campo.setAttribute('aria-invalid', 'true'); campo.focus(); }
    };

    var limpar = function () {
      erro.hidden = true; erro.textContent = '';
      form.querySelectorAll('[aria-invalid]').forEach(function (c) { c.removeAttribute('aria-invalid'); });
    };

    var campoTel = document.getElementById('ag-tel');
    campoTel.addEventListener('input', function () { aplicarMascara(campoTel); });

    form.addEventListener('input', limpar);

    var coletar = function () {
      var nome = document.getElementById('ag-nome');
      var tel = document.getElementById('ag-tel');

      if (nome.value.trim().length < 3) {
        mostrarErro('Por favor, informe o seu nome completo.', nome); return null;
      }
      // 10 dígitos (fixo com DDD) ou 11 (celular com DDD)
      var digitos = tel.value.replace(/\D/g, '');
      if (digitos.length < 10 || digitos.length > 11) {
        mostrarErro('Informe um telefone com DDD — 10 ou 11 dígitos.', tel); return null;
      }
      var quando = escolhaHorario();
      if (!quando) {
        mostrarErro('Escolha um horário.');
        return null;
      }
      return {
        nome: nome.value.trim(),
        telefone: tel.value.trim(),
        tipo: document.getElementById('ag-tipo').value,
        dataISO: quando.dataISO,
        data: quando.data,
        hora: quando.hora,
        origem: document.getElementById('ag-origem').value,
        website: document.getElementById('ag-site').value
      };
    };

    var abrirZap = function (d) {
      var texto = [
        'Olá! Gostaria de agendar uma consulta.', '',
        'Nome: ' + d.nome,
        'Telefone: ' + d.telefone,
        'Tipo: ' + d.tipo,
        'Horário desejado: ' + d.data + ', às ' + d.hora, '',
        'Pedido enviado pelo site caiowandenkolk.com.br'
      ].join('\n');
      var url = 'https://wa.me/' + ZAP_CONSULTORIO + '?text=' + encodeURIComponent(texto);
      if (!window.open(url, '_blank', 'noopener')) { window.location.href = url; }
    };

    form.addEventListener('submit', function (evento) {
      evento.preventDefault();
      limpar();
      var dados = coletar();
      if (!dados) { return; }

      if (!naPagina) { abrirZap(dados); return; }

      botao.setAttribute('aria-busy', 'true');
      rotulo.textContent = 'Enviando…';

      // text/plain evita a requisição de verificação prévia, que o Apps Script não responde
      fetch(URL_PEDIDOS, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(dados)
      }).then(function (r) {
        return r.json();
      }).then(function (resposta) {
        if (!resposta || !resposta.ok) { throw new Error('recusado'); }
        form.querySelectorAll('.campo, .agendar__enviar').forEach(function (e) { e.hidden = true; });
        feito.innerHTML = '<strong>Pedido enviado.</strong>Você receberá o contato pelo telefone informado. Se o horário escolhido já estiver ocupado, oferecemos outras opções — e a consulta é confirmada com 24 horas de antecedência.';
        feito.hidden = false;
        feito.setAttribute('tabindex', '-1');
        feito.focus({ preventScroll: true });
        var suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        feito.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'center' });
      })['catch'](function () {
        botao.removeAttribute('aria-busy');
        rotulo.textContent = 'Enviar pedido';
        mostrarErro('Não consegui enviar agora. Tente novamente ou fale pelo WhatsApp, no link abaixo.');
      });
    });
  }

  // Ano corrente no rodapé
  var ano = document.querySelector('[data-ano]');
  if (ano) { ano.textContent = String(new Date().getFullYear()); }
})();
