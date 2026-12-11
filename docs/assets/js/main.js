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

    // Submenu das doenças: o botão ao lado de "Quando procurar" abre e fecha
    var grupo = nav.querySelector('.nav__grupo');
    var abrirSub = grupo && grupo.querySelector('.nav__abrir');
    var fecharSub = function () {
      if (!grupo || !grupo.classList.contains('aberto')) return false;
      grupo.classList.remove('aberto');
      abrirSub.setAttribute('aria-expanded', 'false');
      return true;
    };
    if (abrirSub) {
      abrirSub.addEventListener('click', function () {
        var aberto = grupo.classList.toggle('aberto');
        abrirSub.setAttribute('aria-expanded', String(aberto));
      });
      document.addEventListener('click', function (e) {
        if (!grupo.contains(e.target)) fecharSub();
      });
      grupo.addEventListener('click', function (e) {
        if (e.target.closest('.nav__sub a')) fecharSub();
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && fecharSub()) {
        abrirSub.focus();
        return;
      }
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
      // limites diferentes para entrar e sair: o cabeçalho encolhe e a
      // página sobe, e com um limite só ele ficaria piscando na borda
      var y = window.scrollY;
      if (y > 40) { cabecalho.classList.add('rolado'); }
      else if (y < 4) { cabecalho.classList.remove('rolado'); }
    };
    // A primeira leitura espera o próximo quadro: lida logo na carga, a
    // posição da rolagem obrigava o navegador a recalcular o layout.
    requestAnimationFrame(aoRolar);
    window.addEventListener('scroll', aoRolar, { passive: true });
  }

  // Link para um cartão dentro de um bloco ainda não revelado (o submenu leva
  // a /quando-procurar/#fan-positivo, por exemplo): o bloco aparece na hora,
  // sem animar, e a página rola de novo. Sem isso o deslocamento da animação
  // deixava o cartão debaixo do cabeçalho.
  function irAoAlvo() {
    var id = decodeURIComponent(location.hash.slice(1));
    var alvo = id && document.getElementById(id);
    if (!alvo) { return; }
    var mudou = false;
    for (var no = alvo; no && no !== document.body; no = no.parentNode) {
      if (no.classList && no.classList.contains('revelar') && !no.classList.contains('visivel')) {
        no.classList.add('revelar--ja', 'visivel');
        mudou = true;
      }
    }
    if (mudou) { alvo.scrollIntoView({ block: 'start', behavior: 'instant' }); }
  }
  irAoAlvo();
  window.addEventListener('hashchange', irAoAlvo);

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

  // Voltar ao topo: aparece depois que a abertura sai da tela
  var aoTopo = document.querySelector('.ao-topo');
  if (aoTopo) {
    var alternar = function () { aoTopo.hidden = window.scrollY < 700; };
    requestAnimationFrame(alternar);
    window.addEventListener('scroll', alternar, { passive: true });
    aoTopo.addEventListener('click', function () {
      var suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: suave ? 'smooth' : 'auto' });
      var primeiro = document.querySelector('.pular');
      if (primeiro) primeiro.focus({ preventScroll: true });
    });
  }

  // Botão "Agendar consulta" fixo do celular: some quando o fim da página
  // (que já tem o botão) ou o rodapé aparecem.
  var fixo = document.querySelector('.agendar-fixo');
  if (fixo && 'IntersectionObserver' in window) {
    var vistos = [];
    var observador = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        vistos = vistos.filter(function (v) { return v !== e.target; });
        if (e.isIntersecting) { vistos.push(e.target); }
      });
      fixo.classList.toggle('agendar-fixo--recolhido', vistos.length > 0);
    });
    document.querySelectorAll('.seguir, .rodape').forEach(function (el) { observador.observe(el); });
  }

  // Horários livres, do Apps Script (agenda-google.gs, endereço terminado em
  // /exec). A resposta fica 2 minutos guardada na aba: a inicial (próximo
  // horário) e a página de agendar não perguntam duas vezes.
  var URL_AGENDA = 'https://script.google.com/macros/s/AKfycbzqA0jGW2CF5jFkGjdG0kw2Kw3RM51FUG87trDA1rddkFiWxcmXN3CyuFRYGLasDM23/exec';
  function buscarAgenda(forcar) {
    var guardada = null;
    try { guardada = JSON.parse(sessionStorage.getItem('agenda') || 'null'); } catch (e) { guardada = null; }
    if (!forcar && guardada && Date.now() - guardada.t < 120000) { return Promise.resolve(guardada.r); }
    return fetch(URL_AGENDA).then(function (r) { return r.json(); }).then(function (r) {
      if (!r || !r.ok || !r.tipos) { throw new Error('agenda'); }
      try { sessionStorage.setItem('agenda', JSON.stringify({ t: Date.now(), r: r })); } catch (e) { /* aba privada */ }
      return r;
    });
  }
  function esquecerAgenda() { try { sessionStorage.removeItem('agenda'); } catch (e) { /* nada */ } }

  // Próximo horário livre no bloco "Agendar consulta" da inicial. Só depois
  // da carga, para não atrasar a primeira tela; se falhar, o bloco fica como era.
  var proximo = document.querySelector('[data-proximo]');
  if (proximo) {
    var mostrarProximo = function () {
      buscarAgenda(false).then(function (r) {
        var d = r.tipos.primeira && r.tipos.primeira.dias[0];
        if (!d || !d.horas.length) { return; }
        var p = d.data.split('-').map(Number);
        var dia = new Date(p[0], p[1] - 1, p[2]);
        var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
        var falta = Math.round((dia - hoje) / 86400000);
        var nomes = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
        var quando = falta === 0 ? 'hoje' : falta === 1 ? 'amanhã' : nomes[dia.getDay()] + ', ' + p[2] + '/' + p[1];
        proximo.textContent = 'Próximo horário: ' + quando + ', às ' + d.horas[0].inicio.replace(/^0/, '').replace(':00', 'h');
        proximo.hidden = false;
      })['catch'](function () { /* sem horário à vista: o bloco fica só com o título */ });
    };
    if (document.readyState === 'complete') { setTimeout(mostrarProximo, 300); }
    else { window.addEventListener('load', function () { setTimeout(mostrarProximo, 300); }); }
  }

  // Agenda em etapas: tipo, dia e horário → dados → confirmação.
  (function () {
    var MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
    var SEMANA = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
    var INICIAIS = ['D','S','T','Q','Q','S','S'];

    // Nome e explicação de cada tipo. O site não mostra preços: o valor é
    // informado pelo WhatsApp antes da consulta e pode variar caso a caso.
    var TIPOS = {
      primeira:   { nome: 'Primeira consulta', info: 'Consulta particular, para quem ainda não é paciente.' },
      retorno:    { nome: 'Retorno', info: '<strong>Sem custo</strong> quando é marcado em até 30 dias depois da última consulta paga, para mostrar exames ou ajustar o tratamento. Depois desse prazo, escolha Seguimento.' },
      seguimento: { nome: 'Seguimento', info: 'Para quem já é paciente: reavaliação dos sintomas, dos exames e do tratamento, quando a última consulta paga foi há mais de 30 dias. Consulta particular.' }
    };

    var $ = function (id) { return document.getElementById(id); };
    var form = $('ag-form');
    if (!form) { return; }

    var etapa1 = $('ag-etapa1'), etapa2 = $('ag-etapa2'), etapa3 = $('ag-etapa3');
    var cal = $('ag-cal'), grade = $('ag-cal-grade'), rotuloMes = $('ag-cal-mes');
    var antes = $('ag-cal-antes'), depois = $('ag-cal-depois'), aviso = $('ag-aviso');
    var blocoHoras = $('ag-horarios'), caixaHoras = $('ag-horas'), atalho = $('ag-atalho');
    var continuar = $('ag-continuar'), erro = $('ag-erro'), enviar = $('ag-enviar');

    var agenda = null;       // resposta do Apps Script: { tipos: { primeira: { dias } ... } }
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
    function mostrarInfo() { $('ag-tipo-info').innerHTML = TIPOS[tipoEscolhido()].info; }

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
      form.querySelectorAll('#ag-passos li').forEach(function (li, i) {
        if (i + 1 === n) { li.setAttribute('aria-current', 'step'); } else { li.removeAttribute('aria-current'); }
        li.classList.toggle('feito', i + 1 < n);
      });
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
      buscarAgenda(forcar).then(function (r) {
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

    // ---------- "Adicionar à minha agenda": arquivo .ics, feito aqui mesmo ----------
    function convite(data, hora, nome) {
      var ini = new Date(data + 'T' + hora + ':00-03:00');
      var fim = new Date(ini.getTime() + 60 * 60 * 1000);
      var utc = function (d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
      return [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//caiowandenkolk.com.br//agenda//PT', 'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        'UID:' + utc(ini) + '-' + Math.random().toString(36).slice(2) + '@caiowandenkolk.com.br',
        'DTSTAMP:' + utc(new Date()), 'DTSTART:' + utc(ini), 'DTEND:' + utc(fim),
        'SUMMARY:' + nome + ' — Dr. Caio Wandenkolk (reumatologia)',
        'LOCATION:Av. Paulista\\, 1048 — 18º andar\\, Bela Vista\\, São Paulo/SP',
        'DESCRIPTION:Chegue 15 minutos antes e leve seus exames e a lista dos remédios que usa. Estacionamento pela Alameda Campinas\\, 300. Para remarcar: WhatsApp (11) 99455-8543.',
        'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Consulta com o Dr. Caio Wandenkolk', 'END:VALARM',
        'END:VEVENT', 'END:VCALENDAR'
      ].join('\r\n');
    }

    // ---------- lembrar nome e e-mail (só se a pessoa marcar; fica no aparelho) ----------
    var lembrar = $('ag-lembrar');
    try {
      var salvos = JSON.parse(localStorage.getItem('agenda-dados') || 'null');
      if (salvos && salvos.nome) {
        $('ag-nome').value = salvos.nome;
        $('ag-email').value = salvos.email || '';
        lembrar.checked = true;
      }
    } catch (e) { /* aba privada */ }
    function lembrarDados(nome, email) {
      try {
        if (lembrar.checked) { localStorage.setItem('agenda-dados', JSON.stringify({ nome: nome, email: email })); }
        else { localStorage.removeItem('agenda-dados'); }
      } catch (e) { /* aba privada */ }
    }
    lembrar.addEventListener('change', function () { if (!lembrar.checked) { lembrarDados(); } });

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

      lembrarDados(nome.value.trim(), email.value.trim());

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
          esquecerAgenda();  // o horário marcado não pode reaparecer como livre
          $('ag-feito-tipo').textContent = TIPOS[tipo].nome + ':';
          $('ag-feito-quando').textContent = quando;
          $('ag-ics').href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(convite(escolha.data, escolha.hora, TIPOS[tipo].nome));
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
