"""Confere o site publicado em docs/ antes de ir ao ar.

    python fonte/conferir_site.py

Roda no deploy (.github/workflows/pages.yml) e em todo PR
(.github/workflows/conferir.yml). Para o deploy se achar:

  1. link interno quebrado: página, arquivo ou âncora (#id) que não existe;
  2. imagem, folha de estilo ou script local que não existe;
  3. classe usada no HTML que não aparece no style.css nem no main.js
     (a quebra do rodapé de dezembro de 2026 foi uma classe sem estilo);
  4. página sem <title>, descrição ou endereço canônico.

docs/app/ (as ferramentas clínicas) fica de fora: vem de outro repositório.
Só usa a biblioteca padrão do Python.
"""
import os
import re
import sys
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs')
RAIZ = os.path.normpath(RAIZ)
DOMINIO = 'caiowandenkolk.com.br'

# Classes que não precisam de estilo próprio: marcam elementos para o script
# ou só agrupam. Acrescente aqui, com o motivo, se a conferência reclamar de
# uma classe que é de propósito sem estilo.
SEM_ESTILO = {
    'pagina',         # <main class="pagina">: o gerador marca as páginas internas
    'rodape__marca',  # só agrupa a marca e o registro no rodapé
}


class Leitor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []      # (atributo, valor)
        self.ids = set()
        self.classes = set()
        self.titulo = False
        self.descricao = False
        self.canonico = False
        self._no_titulo = False
        self._texto_titulo = ''
        self._no_estilo = False
        self.estilo = ''  # <style> da própria página (a de links tem o seu)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            self.ids.add(a['id'])
        for c in (a.get('class') or '').split():
            self.classes.add(c)
        for nome in ('href', 'src'):
            if a.get(nome):
                self.links.append((tag, nome, a[nome]))
        if a.get('srcset'):
            for parte in a['srcset'].split(','):
                url = parte.strip().split(' ')[0]
                if url:
                    self.links.append((tag, 'srcset', url))
        if tag == 'meta' and a.get('name') == 'description' and a.get('content'):
            self.descricao = True
        if tag == 'link' and a.get('rel') == 'canonical' and a.get('href'):
            self.canonico = True
        if tag == 'title':
            self._no_titulo = True
        if tag == 'style':
            self._no_estilo = True

    def handle_endtag(self, tag):
        if tag == 'title':
            self._no_titulo = False
            self.titulo = bool(self._texto_titulo.strip())
        if tag == 'style':
            self._no_estilo = False

    def handle_data(self, data):
        if self._no_titulo:
            self._texto_titulo += data
        if self._no_estilo:
            self.estilo += data


def paginas():
    for pasta, subpastas, arquivos in os.walk(RAIZ):
        rel = os.path.relpath(pasta, RAIZ).replace(os.sep, '/')
        if rel == 'app' or rel.startswith('app/'):
            subpastas[:] = []
            continue
        for a in arquivos:
            if a.endswith('.html'):
                yield os.path.join(pasta, a)


def alvo(caminho_url, origem):
    """Arquivo em docs/ para um caminho do site; None se não for local."""
    if caminho_url.startswith('/'):
        base = RAIZ
        caminho = caminho_url.lstrip('/')
    else:
        base = os.path.dirname(origem)
        caminho = caminho_url
    arquivo = os.path.normpath(os.path.join(base, unquote(caminho)))
    if caminho_url.endswith('/') or caminho == '':
        arquivo = os.path.join(arquivo, 'index.html')
    elif os.path.isdir(arquivo):
        arquivo = os.path.join(arquivo, 'index.html')
    return arquivo


def main():
    css = open(os.path.join(RAIZ, 'assets', 'css', 'style.css'), encoding='utf-8').read()
    js = open(os.path.join(RAIZ, 'assets', 'js', 'main.js'), encoding='utf-8').read()
    def classes_de(texto):
        return set(re.findall(r'\.(-?[_a-zA-Z][\w-]*)', re.sub(r'/\*.*?\*/', '', texto, flags=re.S)))
    classes_css = classes_de(css)
    sem_estilo = {}  # classe -> páginas

    lidas = {}
    for p in paginas():
        leitor = Leitor()
        leitor.feed(open(p, encoding='utf-8').read())
        lidas[os.path.normpath(p)] = leitor

    erros = []
    for p, leitor in sorted(lidas.items()):
        nome = os.path.relpath(p, RAIZ).replace(os.sep, '/')

        if nome != '404.html':
            if not leitor.titulo:
                erros.append('%s: sem <title>' % nome)
            if not leitor.descricao:
                erros.append('%s: sem <meta name="description">' % nome)
            if not leitor.canonico:
                erros.append('%s: sem <link rel="canonical">' % nome)

        for tag, atributo, url in leitor.links:
            partes = urlsplit(url)
            if partes.scheme in ('mailto', 'tel', 'data', 'javascript'):
                continue
            if partes.scheme in ('http', 'https'):
                if partes.netloc.replace('www.', '') != DOMINIO:
                    continue  # link externo: não é conferido aqui
                caminho = partes.path or '/'
            elif partes.scheme or partes.netloc:
                continue
            else:
                caminho = partes.path
            if caminho.startswith('/app/'):
                continue
            if caminho == '':
                arquivo = p  # só âncora, na própria página
            else:
                arquivo = alvo(caminho, p)
                if not os.path.isfile(arquivo):
                    erros.append('%s: %s="%s" aponta para algo que não existe' % (nome, atributo, url))
                    continue
            if partes.fragment and arquivo.endswith('.html'):
                destino = lidas.get(os.path.normpath(arquivo))
                if destino is not None and partes.fragment not in destino.ids:
                    erros.append('%s: %s="%s" aponta para uma âncora que não existe' % (nome, atributo, url))

        proprias = classes_de(leitor.estilo)
        for c in sorted(leitor.classes):
            if c in classes_css or c in proprias or c in SEM_ESTILO:
                continue
            if re.search(r'[\'"\s.]%s[\'"\s]' % re.escape(c), js):
                continue  # usada pelo script
            sem_estilo.setdefault(c, []).append(nome)

    for c, onde in sorted(sem_estilo.items()):
        lista = ', '.join(onde[:3]) + (' e mais %d' % (len(onde) - 3) if len(onde) > 3 else '')
        erros.append('a classe "%s" não tem estilo no style.css nem uso no main.js (%s)' % (c, lista))

    if erros:
        print('A conferência achou %d problema(s):' % len(erros))
        for e in erros:
            print('  - ' + e)
        sys.exit(1)
    print('ok: %d páginas conferidas (links, âncoras, imagens, classes e títulos)' % len(lidas))


if __name__ == '__main__':
    main()
