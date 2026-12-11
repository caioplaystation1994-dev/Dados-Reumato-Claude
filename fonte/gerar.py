#!/usr/bin/env python3
"""Gera as páginas do site a partir de fonte/site.html.

    python fonte/gerar.py             escreve as páginas em docs/
    python fonte/gerar.py --conferir  só confere se docs/ está em dia (usado
                                      no deploy; sai com erro se não estiver)

fonte/site.html tem o site inteiro: cabeçalho, herói, todas as seções e
rodapé. Daqui saem:

  docs/index.html          a página inicial: só o herói
  docs/<pagina>/index.html uma página para cada <section data-pagina="...">,
                           com título e descrição próprios (data-titulo e
                           data-descricao), a barra "← Início" no topo e, no
                           fim, o assunto seguinte e o botão de agendar
  docs/doencas/<doenca>/   uma página para cada doença (<section ...
                           data-grupo="doenca">): fica fora da sequência
                           "Próximo"; a barra do topo e o fim da página levam
                           de volta a "Quando procurar"
  docs/sitemap.xml         todas as páginas

Em cada página, um link "#id" para uma seção vira o endereço da página dela
("#agendar" → "/agendar/", "#topo" → "/"), "assets/" vira "/assets/" e o item
do menu do cabeçalho da página fica marcado (aria-current). Só usa a
biblioteca padrão do Python.
"""
import io
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTE = os.path.join(RAIZ, 'fonte', 'site.html')
DOCS = os.path.join(RAIZ, 'docs')
DOMINIO = 'https://caiowandenkolk.com.br'

# Estatísticas de visitas sem cookies (GoatCounter). Com o código da conta
# (o "xxx" de xxx.goatcounter.com), todas as páginas geradas passam a contar
# visitas; vazio, o site não carrega nada. Ver SITE.md, "Estatísticas".
GOATCOUNTER = 'caiowandenkolk'
ESTATISTICAS = ('<script data-goatcounter="https://%s.goatcounter.com/count" '
                'async src="//gc.zgo.at/count.js"></script>\n')

BARRA = '''
  <!-- Barra do topo das páginas internas (gerada por fonte/gerar.py). -->
  <div class="tela-voltar">
    <div class="container">
      <a href="%s"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>%s</a>
    </div>
  </div>
'''
BARRA_INICIO = BARRA % ('/', 'Início')
BARRA_DOENCA = BARRA % ('/quando-procurar/', 'Quando procurar')

# Fim de cada página interna: o assunto seguinte, na ordem das seções da
# fonte, e o botão de agendar. A página de agendar não leva este bloco.
SEGUIR = '''
  <!-- Fim da página (gerado por fonte/gerar.py): o assunto seguinte e o agendamento. -->
  <nav class="seguir" aria-label="Continuar">
    <div class="container">
      <div class="seguir__caixa">
        %s
        <a class="btn btn--primario" href="/agendar/">Agendar consulta</a>
      </div>
    </div>
  </nav>
'''
# Botão fixo do celular (some no computador pelo CSS), nas páginas internas
# menos a de agendar.
AGENDAR_FIXO = '''
  <a class="btn btn--primario agendar-fixo" href="/agendar/">Agendar consulta</a>
'''
SETA = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" '
        'aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>')
PROXIMO = '<a class="seguir__proximo" href="%s"><span><small>Próximo</small><b>%s</b></span>' + SETA + '</a>'
VOLTA_DOENCAS = ('<a class="seguir__proximo" href="/quando-procurar/"><span><small>Outras doenças</small>'
                 '<b>Ver todos os motivos para a consulta</b></span>' + SETA + '</a>')
ULTIMO = ('<p class="seguir__proximo"><span><small>Pronto para marcar?</small>'
          '<b>Escolha um horário livre na agenda</b></span></p>')

AVISO = ('<!-- Gerado por fonte/gerar.py a partir de fonte/site.html. '
         'Não edite aqui: edite a fonte e rode  python fonte/gerar.py -->\n')


def ler(caminho):
    with io.open(caminho, encoding='utf-8', newline='') as f:
        return f.read().replace('\r\n', '\n')


def trocar(texto, padrao, novo, nome):
    resultado, n = re.subn(padrao, lambda m: novo, texto, count=1, flags=re.S)
    if n != 1:
        sys.exit('fonte/site.html: não achei ' + nome)
    return resultado


def atributo(tag, nome):
    m = re.search(r'\b%s="([^"]*)"' % nome, tag)
    return m.group(1) if m else None


def gerar():
    fonte = ler(FONTE)
    fonte = re.sub(r'\A<!DOCTYPE html>\n<!--.*?-->\n', '<!DOCTYPE html>\n', fonte, flags=re.S)

    abre, fecha = '<main id="conteudo">', '</main>'
    i, j = fonte.index(abre), fonte.index(fecha)
    antes, miolo, depois = fonte[:i], fonte[i + len(abre):j], fonte[j:]

    # Cada bloco: os comentários logo antes de uma <section> do primeiro
    # nível, e a seção inteira.
    blocos = re.findall(
        r'((?:^  <!--.*?-->\n)*^  (<section\b[^>]*>).*?^  </section>\n)',
        miolo, flags=re.S | re.M)
    if not blocos:
        sys.exit('fonte/site.html: nenhuma <section> dentro de <main>')

    paginas = []  # (id, caminho, titulo, descricao, bloco)
    doencas = []  # as páginas de doença, fora da sequência "Próximo"
    inicial = None
    for bloco, tag in blocos:
        ident = atributo(tag, 'id')
        pagina = atributo(tag, 'data-pagina')
        if ident == 'topo':
            inicial = bloco
        elif pagina:
            titulo = atributo(tag, 'data-titulo')
            descricao = atributo(tag, 'data-descricao')
            if not (titulo and descricao):
                sys.exit('fonte/site.html: a seção #%s precisa de data-titulo e data-descricao' % ident)
            grupo = doencas if atributo(tag, 'data-grupo') == 'doenca' else paginas
            grupo.append((ident, '/%s/' % pagina, titulo, descricao, bloco))
        else:
            sys.exit('fonte/site.html: a seção #%s não tem data-pagina' % ident)
    if inicial is None:
        sys.exit('fonte/site.html: falta o herói (<section id="topo">)')

    enderecos = {'topo': '/'}
    enderecos.update({p[0]: p[1] for p in paginas + doencas})

    # nome curto de cada seção: o texto do link dela no menu do cabeçalho
    menu = re.search(r'<nav class="nav".*?</nav>', antes, flags=re.S).group(0)
    nomes = dict(re.findall(r'<a [^>]*href="#([a-z-]+)">([^<]+)</a>', menu))

    def montar(caminho, conteudo, classe, titulo=None, descricao=None):
        html = antes + '<main id="conteudo"%s>' % classe + conteudo + '\n' + depois

        # links para seções viram endereços de página; assets ficam absolutos
        html = re.sub(r'href="#([a-z-]+)"',
                      lambda m: 'href="%s"' % enderecos.get(m.group(1), '#' + m.group(1)), html)
        html = re.sub(r'\b(href|src|srcset)="assets/', r'\1="/assets/', html)
        # os dados de cada página não vão para o HTML publicado
        html = re.sub(r'\n\s*data-(pagina|titulo|descricao|grupo)="[^"]*"', '', html)

        # item do menu do cabeçalho desta página
        def marcar(m):
            return re.sub(r'<a ([^>]*)href="%s">' % re.escape(caminho),
                          r'<a \1href="%s" aria-current="page">' % caminho, m.group(0), count=1)
        html = re.sub(r'<nav class="nav".*?</nav>', marcar, html, count=1, flags=re.S)

        if titulo:
            url = DOMINIO + caminho
            html = trocar(html, r'<title>.*?</title>', '<title>%s</title>' % titulo, '<title>')
            html = trocar(html, r'<meta name="description" content="[^"]*">',
                          '<meta name="description" content="%s">' % descricao, 'meta description')
            html = trocar(html, r'<link rel="canonical" href="[^"]*">',
                          '<link rel="canonical" href="%s">' % url, 'link canonical')
            html = trocar(html, r'<meta property="og:title" content="[^"]*">',
                          '<meta property="og:title" content="%s">' % titulo, 'og:title')
            html = trocar(html, r'<meta property="og:description" content="[^"]*">',
                          '<meta property="og:description" content="%s">' % descricao, 'og:description')
            html = trocar(html, r'<meta property="og:url" content="[^"]*">',
                          '<meta property="og:url" content="%s">' % url, 'og:url')
            # os dados estruturados e o redirecionamento dos links antigos
            # ficam só na página inicial
            html = trocar(html, r'\n<!-- Dados estruturados.*?</script>\n', '\n', 'dados estruturados')
            html = trocar(html, r'<script>\n  // Links antigos.*?</script>\n', '', 'redirecionamento')

        if titulo:
            # o título de cada página interna é o h1 dela (para leitores de tela)
            i = html.index('<main')
            html = html[:i] + re.sub(r'<h2([^>]*)>(.*?)</h2>', r'<h1 class="titulo-pagina"\1>\2</h1>',
                                     html[i:], count=1, flags=re.S)
            html = html.replace('<h1 class="titulo-pagina" class="', '<h1 class="titulo-pagina ')

        if GOATCOUNTER:
            html = trocar(html, r'</head>', ESTATISTICAS % GOATCOUNTER + '</head>', '</head>')
        return html.replace('<!DOCTYPE html>\n', '<!DOCTYPE html>\n' + AVISO, 1)

    saidas = {'index.html': montar('/', '\n' + inicial, '')}
    for n, (ident, caminho, titulo, descricao, bloco) in enumerate(paginas):
        arquivo = caminho.strip('/') + '/index.html'
        fim = ''
        if ident != 'agendar':
            seguinte = paginas[n + 1] if n + 1 < len(paginas) else None
            if seguinte and seguinte[0] != 'agendar':
                fim = SEGUIR % (PROXIMO % (seguinte[1], nomes[seguinte[0]]))
            else:
                fim = SEGUIR % ULTIMO
            fim += AGENDAR_FIXO
        saidas[arquivo] = montar(caminho, BARRA_INICIO + '\n' + bloco + fim, ' class="pagina"',
                                 titulo, descricao)

    for ident, caminho, titulo, descricao, bloco in doencas:
        fim = SEGUIR % VOLTA_DOENCAS + AGENDAR_FIXO
        saidas[caminho.strip('/') + '/index.html'] = montar(
            caminho, BARRA_DOENCA + '\n' + bloco + fim, ' class="pagina"', titulo, descricao)

    urls = ['/'] + [p[1] for p in paginas + doencas]
    saidas['sitemap.xml'] = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<!-- Gerado por fonte/gerar.py. -->\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + ''.join('  <url><loc>%s%s</loc></url>\n' % (DOMINIO, u) for u in urls)
        + '</urlset>\n')
    return saidas


def main():
    conferir = '--conferir' in sys.argv[1:]
    saidas = gerar()
    diferentes = []
    for arquivo, conteudo in saidas.items():
        caminho = os.path.join(DOCS, arquivo)
        atual = ler(caminho) if os.path.exists(caminho) else None
        if atual == conteudo:
            continue
        diferentes.append(arquivo)
        if not conferir:
            os.makedirs(os.path.dirname(caminho), exist_ok=True)
            with io.open(caminho, 'w', encoding='utf-8', newline='\n') as f:
                f.write(conteudo)
    if conferir:
        if diferentes:
            print('docs/ não está em dia com fonte/site.html: ' + ', '.join(diferentes))
            print('Rode  python fonte/gerar.py  e faça o commit do resultado.')
            sys.exit(1)
        print('ok: docs/ em dia com fonte/site.html (%d arquivos)' % len(saidas))
    else:
        print('gerados: ' + (', '.join(diferentes) if diferentes else 'nada mudou'))


if __name__ == '__main__':
    main()
