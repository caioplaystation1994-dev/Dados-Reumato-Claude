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

  var form = document.getElementById('form-agendar');
  if (form) {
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
        'Preencha os campos ao lado e envie. O pedido chega direto ao consultório, e o contato é feito para confirmar a data e o horário disponíveis.';
      document.getElementById('ag-nota').innerHTML =
        'Este formulário envia um <strong>pedido</strong>, não confirma horário. Seus dados são usados apenas para o contato do consultório e não são compartilhados.';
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
      return {
        nome: nome.value.trim(),
        telefone: tel.value.trim(),
        tipo: document.getElementById('ag-tipo').value,
        dia: document.getElementById('ag-dia').value,
        hora: document.getElementById('ag-hora').value,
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
        'Dia de preferência: ' + d.dia,
        'Horário de preferência: ' + d.hora, '',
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
        form.querySelectorAll('.campo, .agendar__enviar, .agendar__alternativa').forEach(function (e) { e.hidden = true; });
        feito.innerHTML = '<strong>Pedido enviado.</strong>Você receberá o contato pelo telefone informado, no próximo dia de atendimento.';
        feito.hidden = false;
        feito.setAttribute('tabindex', '-1');
        feito.focus();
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
