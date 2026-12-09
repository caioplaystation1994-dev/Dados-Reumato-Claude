/* Interações do site: menu mobile, sombra do cabeçalho, revelação ao rolar, agenda e ano do rodapé. */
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

  // WhatsApp flutuante: no celular, sai de cena enquanto os atalhos do herói
  // estão na tela, para não cobrir o último deles. No desktop os atalhos não
  // aparecem, então o botão nunca é recolhido.
  var zap = document.querySelector('.zap');
  var atalhos = document.querySelector('.atalhos');
  if (zap && atalhos && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entradas) {
      zap.classList.toggle('zap--recolhido', entradas[0].isIntersecting);
    }).observe(atalhos);
  }

  // Telas: cada seção abre sozinha, como uma página, a partir do endereço
  // (#atuacao, #sobre, #agendar...). A página inicial mostra só o herói. O
  // botão de voltar do navegador e os links diretos
  // (caiowandenkolk.com.br/#agendar) funcionam, porque tudo sai do endereço.
  // O item do menu do cabeçalho da tela aberta fica marcado.
  var raiz = document.documentElement;
  var telas = Array.prototype.slice.call(document.querySelectorAll('main > .secao[id]'));
  var itensMenu = Array.prototype.slice.call(document.querySelectorAll('.nav a[href^="#"]:not(.btn)'));
  var posicaoInicio = 0;

  function mostrarTela() {
    var id = window.location.hash.slice(1);
    var atual = null;
    telas.forEach(function (s) { if (s.id === id) atual = s; });
    var estavaAberta = raiz.classList.contains('tela-aberta');
    if (atual && !estavaAberta) posicaoInicio = window.scrollY;

    raiz.classList.add('telas');
    raiz.classList.toggle('tela-aberta', !!atual);
    telas.forEach(function (s) { s.classList.toggle('tela-atual', s === atual); });
    itensMenu.forEach(function (a) {
      var marcado = a.getAttribute('href') === (atual ? '#' + atual.id : '#topo');
      if (marcado) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    if (atual) {
      atual.querySelectorAll('.revelar').forEach(function (r) { r.classList.add('visivel'); });
      window.scrollTo({ top: 0, behavior: 'instant' });
      var titulo = atual.querySelector('h2');
      if (titulo) {
        titulo.setAttribute('tabindex', '-1');
        titulo.focus({ preventScroll: true });
      }
    } else if (estavaAberta) {
      window.scrollTo({ top: posicaoInicio, behavior: 'instant' });
    }
  }

  if (telas.length) {
    mostrarTela();
    window.addEventListener('hashchange', mostrarTela);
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

  // Agenda em etapas: tipo, dia e horário → dados → confirmação.
  (function () {
    // Endereço do Apps Script (agenda-google.gs), que termina em /exec.
    var URL_AGENDA = 'https://script.google.com/macros/s/AKfycbzqA0jGW2CF5jFkGjdG0kw2Kw3RM51FUG87trDA1rddkFiWxcmXN3CyuFRYGLasDM23/exec';
    var MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
    var SEMANA = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
    var INICIAIS = ['D','S','T','Q','Q','S','S'];

    // Nome e explicação de cada tipo. {valor} vira o preço que o programa informa.
    var TIPOS = {
      primeira:   { nome: 'Primeira consulta', info: 'Consulta particular: <strong>{valor}</strong>.' },
      retorno:    { nome: 'Retorno', info: '<strong>Sem custo</strong> em até 30 dias após a última consulta paga, para mostrar exames e ajustar o tratamento. Depois desse prazo, escolha Seguimento.' },
      seguimento: { nome: 'Seguimento', info: 'Para quem já é paciente: reavaliação dos sintomas, dos exames e do tratamento, quando a última consulta paga foi há mais de 30 dias. Consulta particular: <strong>{valor}</strong>.' }
    };

    var $ = function (id) { return document.getElementById(id); };
    var form = $('ag-form');
    if (!form) { return; }

    var etapa1 = $('ag-etapa1'), etapa2 = $('ag-etapa2'), etapa3 = $('ag-etapa3');
    var cal = $('ag-cal'), grade = $('ag-cal-grade'), rotuloMes = $('ag-cal-mes');
    var antes = $('ag-cal-antes'), depois = $('ag-cal-depois'), aviso = $('ag-aviso');
    var blocoHoras = $('ag-horarios'), caixaHoras = $('ag-horas'), atalho = $('ag-atalho');
    var continuar = $('ag-continuar'), erro = $('ag-erro'), enviar = $('ag-enviar');

    var agenda = null;       // resposta do Apps Script: { tipos: { primeira: { preco, dias } ... } }
    var livres = {};         // 'AAAA-MM-DD' → [{ inicio, fim }] do tipo escolhido
    var meses = [];          // [ano, mês] com algum dia livre
    var mesAtual = 0;
    var escolha = { data: null, hora: null };
    var avisoPendente = '';

    // ---------- textos ----------
    function partes(iso) { var p = iso.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
    function rotuloDia(iso) { var d = partes(iso); return SEMANA[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()]; }
    function maiuscula(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
    function rotuloHora(h) { return h.replace(/^0/, '').replace(':00', 'h').replace(':', 'h'); }
    function iso(a, m, d) { return a + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
    function tipoEscolhido() { return form.querySelector('input[name=tipo]:checked').value; }
    function suave() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'; }
    // '800,00' → 'R$ 800'; '0,00' → 'sem custo'
    function valor(preco) {
      if (!preco) { return ''; }
      var n = Number(preco.replace(/\./g, '').replace(',', '.'));
      if (!n) { return 'sem custo'; }
      return 'R$ ' + (n % 1 ? preco : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
    }
    function precoDoTipo(t) { return agenda && agenda.tipos[t] ? valor(agenda.tipos[t].preco) : ''; }

    function mostrarInfo() {
      var t = tipoEscolhido(), v = precoDoTipo(t);
      $('ag-tipo-info').innerHTML = TIPOS[t].info.replace('{valor}', v || 'consulte o consultório');
    }

    // ---------- calendário ----------
    function desenharMes() {
      grade.innerHTML = '';
      INICIAIS.forEach(function (s) {
        var c = document.createElement('span'); c.className = 'cal__sem'; c.textContent = s; c.setAttribute('aria-hidden', 'true');
        grade.appendChild(c);
      });
      var hoje = new Date();
      var ano = meses.length ? meses[mesAtual][0] : hoje.getFullYear();
      var mes = meses.length ? meses[mesAtual][1] : hoje.getMonth();
      rotuloMes.textContent = maiuscula(MESES[mes]) + ' de ' + ano;
      var primeiro = new Date(ano, mes, 1).getDay();
      var total = new Date(ano, mes + 1, 0).getDate();
      for (var i = 0; i < primeiro; i++) { grade.appendChild(document.createElement('span')); }
      for (var d = 1; d <= total; d++) {
        var chave = iso(ano, mes, d);
        var livre = !!livres[chave];
        var b = document.createElement(livre ? 'button' : 'span');
        b.className = 'cal__dia' + (livre ? ' cal__dia--livre' : '');
        b.textContent = d;
        if (livre) {
          b.type = 'button';
          b.dataset.data = chave;
          b.setAttribute('aria-label', rotuloDia(chave) + ', com horário livre');
          b.setAttribute('aria-pressed', chave === escolha.data ? 'true' : 'false');
        } else {
          b.setAttribute('aria-hidden', 'true');
        }
        grade.appendChild(b);
      }
      antes.disabled = !meses.length || mesAtual === 0;
      depois.disabled = !meses.length || mesAtual === meses.length - 1;
    }

    grade.addEventListener('click', function (e) {
      var b = e.target.closest('.cal__dia--livre');
      if (b) { escolherDia(b.dataset.data); }
    });
    antes.addEventListener('click', function () { mesAtual--; desenharMes(); });
    depois.addEventListener('click', function () { mesAtual++; desenharMes(); });

    // ---------- horários ----------
    function escolherDia(data) {
      escolha = { data: data, hora: null };
      var p = partes(data);
      meses.forEach(function (m, i) { if (m[0] === p.getFullYear() && m[1] === p.getMonth()) { mesAtual = i; } });
      desenharMes();
      $('ag-horarios-titulo').textContent = 'Horários de ' + rotuloDia(data);
      caixaHoras.innerHTML = '';
      livres[data].forEach(function (h) {
        var l = document.createElement('label');
        l.className = 'ag-hora';
        l.innerHTML = '<input type="radio" name="hora"><span></span>';
        l.querySelector('input').value = h.inicio;
        l.querySelector('span').textContent = rotuloHora(h.inicio);
        caixaHoras.appendChild(l);
      });
      blocoHoras.hidden = false;
      continuar.disabled = true;
    }

    caixaHoras.addEventListener('change', function (e) { escolha.hora = e.target.value; continuar.disabled = false; });

    // ---------- etapas ----------
    function irPara(n) {
      etapa1.hidden = n !== 1; etapa2.hidden = n !== 2; etapa3.hidden = n !== 3;
      erro.hidden = true;
      var alvo = n === 1 ? etapa1 : n === 2 ? etapa2 : etapa3;
      var topo = form.getBoundingClientRect().top;
      if (topo < 0) { form.scrollIntoView({ behavior: suave(), block: 'start' }); }
      if (n === 2) { setTimeout(function () { $('ag-nome').focus({ preventScroll: true }); }, 50); }
      if (n === 3) { $('ag-feito').focus({ preventScroll: true }); }
      return alvo;
    }

    continuar.addEventListener('click', function () {
      if (!escolha.data || !escolha.hora) { return; }
      var t = tipoEscolhido();
      $('ag-resumo-tipo').textContent = TIPOS[t].nome;
      $('ag-resumo-quando').textContent = maiuscula(rotuloDia(escolha.data)) + ', às ' + rotuloHora(escolha.hora);
      var v = precoDoTipo(t);
      $('ag-resumo-valor').textContent = v ? (v === 'sem custo' ? 'Sem custo' : 'Consulta particular: ' + v) : '';
      irPara(2);
    });
    $('ag-voltar').addEventListener('click', function () { irPara(1); });

    // ---------- carregar a agenda ----------
    function carregar(forcar) {
      escolha = { data: null, hora: null };
      blocoHoras.hidden = true; atalho.hidden = true; aviso.hidden = true; continuar.disabled = true;
      cal.hidden = false;
      if (agenda && !forcar) { montar(); return; }
      livres = {}; meses = []; mesAtual = 0;
      cal.classList.add('cal--carregando'); cal.setAttribute('aria-busy', 'true');
      desenharMes();
      if (!URL_AGENDA) { falhar(); return; }
      fetch(URL_AGENDA).then(function (r) { return r.json(); }).then(function (r) {
        if (!r || !r.ok || !r.tipos) { throw new Error('agenda'); }
        agenda = r;
        montar();
      })['catch'](falhar);
    }

    function falhar() {
      cal.hidden = true;
      aviso.innerHTML = 'Não consegui carregar os horários agora. Recarregue a página ou fale pelo WhatsApp.';
      aviso.hidden = false;
    }

    function montar() {
      mostrarInfo();
      cal.classList.remove('cal--carregando'); cal.removeAttribute('aria-busy');
      var dados = agenda.tipos[tipoEscolhido()] || { dias: [] };
      livres = {}; meses = []; mesAtual = 0;
      dados.dias.forEach(function (d) {
        livres[d.data] = d.horas;
        var p = partes(d.data);
        if (!meses.some(function (m) { return m[0] === p.getFullYear() && m[1] === p.getMonth(); })) { meses.push([p.getFullYear(), p.getMonth()]); }
      });
      if (!meses.length) {
        cal.hidden = true;
        aviso.textContent = 'Não há horários livres nas próximas semanas. Fale pelo WhatsApp para entrar na lista de espera.';
        aviso.hidden = false;
        return;
      }
      var primeiro = dados.dias[0];
      var pd = partes(primeiro.data);
      atalho.textContent = 'Próximo livre: ' + SEMANA[pd.getDay()] + ', ' + pd.getDate() + '/' + (pd.getMonth() + 1) + ', às ' + rotuloHora(primeiro.horas[0].inicio) + ' →';
      atalho.hidden = false;
      escolherDia(primeiro.data);
      if (avisoPendente) { aviso.textContent = avisoPendente; aviso.hidden = false; avisoPendente = ''; }
    }

    // Atalho: escolhe de uma vez o primeiro dia e o primeiro horário livres.
    atalho.addEventListener('click', function () {
      var dias = agenda.tipos[tipoEscolhido()].dias;
      escolherDia(dias[0].data);
      var r = caixaHoras.querySelector('input');
      r.checked = true; escolha.hora = r.value; continuar.disabled = false;
      continuar.focus();
    });

    form.addEventListener('change', function (e) { if (e.target.name === 'tipo') { carregar(false); } });

    // ---------- máscaras: 11973203905 → (11) 97320-3905; 05031990 → 05/03/1990 ----------
    var celular = $('ag-celular'), nascimento = $('ag-nascimento');
    celular.addEventListener('input', function () {
      var d = celular.value.replace(/\D/g, '').slice(0, 11);
      var f = d.length > 2 ? '(' + d.slice(0, 2) + ') ' + d.slice(2) : d;
      if (d.length > 6) { f = '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4); }
      celular.value = f;
    });
    nascimento.addEventListener('input', function () {
      var d = nascimento.value.replace(/\D/g, '').slice(0, 8);
      nascimento.value = d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4)
                       : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
    });

    function nascimentoISO() {
      var m = nascimento.value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (!m) { return null; }
      var d = new Date(+m[3], +m[2] - 1, +m[1]);
      if (d.getDate() !== +m[1] || d.getMonth() !== +m[2] - 1 || d > new Date() || +m[3] < 1900) { return null; }
      return m[3] + '-' + m[2] + '-' + m[1];
    }

    function mostrarErro(texto, campo) {
      erro.textContent = texto; erro.hidden = false;
      if (campo) { campo.setAttribute('aria-invalid', 'true'); campo.focus(); }
    }

    // ---------- envio ----------
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (etapa2.hidden) { return; }
      erro.hidden = true;
      form.querySelectorAll('[aria-invalid]').forEach(function (c) { c.removeAttribute('aria-invalid'); });

      var nome = $('ag-nome'), email = $('ag-email');
      if (nome.value.trim().split(/\s+/).length < 2) { return mostrarErro('Escreva o nome completo.', nome); }
      if (!nascimentoISO()) { return mostrarErro('Confira a data de nascimento (dia/mês/ano).', nascimento); }
      if (!/^\d{10,11}$/.test(celular.value.replace(/\D/g, ''))) { return mostrarErro('Confira o celular, com DDD.', celular); }
      if (!/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(email.value.trim())) { return mostrarErro('Confira o e-mail.', email); }

      var tipo = tipoEscolhido();
      var quando = $('ag-resumo-quando').textContent;
      var rotulo = enviar.querySelector('span');
      enviar.setAttribute('aria-busy', 'true');
      rotulo.textContent = 'Marcando…';
      var pronto = function () { enviar.removeAttribute('aria-busy'); rotulo.textContent = 'Confirmar agendamento'; };

      // text/plain evita a verificação prévia, que o Apps Script não responde.
      fetch(URL_AGENDA, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          tipo: tipo, data: escolha.data, hora: escolha.hora,
          nome: nome.value.trim(), nascimento: nascimentoISO(),
          celular: celular.value, email: email.value.trim(),
          website: $('ag-site').value
        })
      }).then(function (r) { return r.json(); }).then(function (r) {
        pronto();
        if (r && r.ok) {
          var feito = $('ag-feito');
          feito.innerHTML = '<strong>' + TIPOS[tipo].nome + '</strong>';
          feito.appendChild(document.createTextNode(quando +
            ', na Av. Paulista, 1048 — 18º andar. Mandamos a confirmação para o seu e-mail e um lembrete na véspera. Se precisar remarcar, fale pelo WhatsApp.'));
          irPara(3);
          return;
        }
        if (r && r.erro === 'ocupado') {
          avisoPendente = 'Esse horário acabou de ser ocupado. Escolha outro, por favor.';
          irPara(1); carregar(true);
          return;
        }
        if (r && r.erro === 'dados') { return mostrarErro('Confira os dados: nome completo, data de nascimento, celular com DDD e e-mail.'); }
        mostrarErro('Não consegui marcar agora. Tente de novo ou fale pelo WhatsApp. (código: ' + ((r && r.erro) || 'sem resposta') + ')');
      })['catch'](function () {
        pronto();
        mostrarErro('Não consegui marcar agora. Tente de novo ou fale pelo WhatsApp. (código: conexão)');
      });
    });

    carregar(true);
  })();

  // Ano corrente no rodapé
  var ano = document.querySelector('[data-ano]');
  if (ano) { ano.textContent = String(new Date().getFullYear()); }
})();
