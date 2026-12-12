# caiowandenkolk.com.br — site do Dr. Caio Wandenkolk

Site estático (HTML, CSS e JavaScript puros, sem dependências), publicado no
GitHub Pages em **https://caiowandenkolk.com.br**. As páginas saem de um
arquivo só, `fonte/site.html`, por um script em Python (`fonte/gerar.py`,
seção 3, "Páginas"); o resultado, em `docs/`, é o que vai ao ar.

Este arquivo é a memória do projeto: como o site é publicado, por que algumas
decisões foram tomadas e o que ainda está pendente. Quem precisar mexer aqui
daqui a um ano deve conseguir se orientar só por ele.

Ele fica na **raiz do repositório**, fora de `docs/`, de propósito: tudo que
está dentro de `docs/` é publicado no domínio, e este arquivo descreve a tela de
senha das ferramentas internas. Não deve ficar
acessível em `caiowandenkolk.com.br/README.md` — era o que acontecia até
novembro de 2026, quando ele ainda morava em `docs/`.

O repositório se chama **`site-consultorio`** desde 8 de dezembro de 2026; antes
era `Dados-Reumato-Claude`. Os outros repositórios e a regra sobre dados de
pacientes estão na seção 12.

```
fonte/
├── site.html                     O site inteiro: edite aqui
└── gerar.py                      Gera as páginas de docs/ a partir dele

docs/
├── index.html                    Página inicial (gerada) — só o herói
├── quando-procurar/, consulta/,  Uma página por seção (geradas)
│   sobre/, duvidas/,
│   localizacao/, agendar/
├── links/index.html              Página de links da bio do Instagram (1º botão: agenda online, /agendar/)
├── 404.html                      Página de erro
├── robots.txt                    Instruções para buscadores
├── sitemap.xml                   Mapa do site (gerado)
├── CNAME                         Domínio próprio
├── .nojekyll                     Impede o processamento Jekyll
├── app/                          Montada na publicação, não versionada (seção 8)
└── assets/
    ├── css/style.css             Estilos — paleta e tipografia no :root
    ├── fonts/*.woff2             Fontes hospedadas aqui, não no Google (@font-face no <head>)
    ├── js/main.js                Menu, revelação ao rolar, voltar ao topo, agenda
    └── img/                      Retratos, capa social e ícones
```

---

## 1. Como o site é publicado — leia antes de mexer

**Todo push na `main` publica no domínio, em poucos minutos.** Não há ambiente
de teste nem etapa de aprovação. O que for enviado vai ao ar.

| Caminho | O que é |
|---|---|
| `docs/` | O site publicado — a raiz do domínio |
| `.github/workflows/pages.yml` | O workflow que monta e publica |
| `agenda-google.gs` | O programa da agenda (seção 9) |

**As ferramentas clínicas de `/app/` não moram aqui** desde 8 de dezembro de
2026: estão no repositório privado `ferramentas-clinicas` (seção 8). Na hora
de publicar, o workflow busca esse repositório com o segredo
`FERRAMENTAS_TOKEN`, roda o script dele, que monta `docs/app/` com a tela de
senha, confere o resultado e publica `docs/`. `docs/app/` não é versionado
aqui.

O workflow roda a cada push na `main`, à mão (*Actions → Deploy GitHub Pages
→ Run workflow*) e quando o `ferramentas-clinicas` avisa que mudou.

### A origem em Settings → Pages precisa ser "GitHub Actions"

Essa configuração não está no código e é o ponto mais frágil de tudo isto.
Se ela voltar para **Deploy from a branch**, o GitHub passa a servir o `docs/`
de uma branch, *ignorando* o workflow — e o site congela no conteúdo daquela
branch sem nenhum erro visível.

Foi o que aconteceu entre 16 e 24 de novembro de 2026: a origem voltou a apontar
para `claude/happy-ride-mp97bp`, uma branch antiga onde o site morava antes da
consolidação de outubro. O domínio passou a servir as ferramentas de setembro —
o portal oferecia um laudo já aposentado e o app de documentos imprimia a data
no rodapé — enquanto a `main` seguia correta. Ninguém reverteu nada; só mudou de
onde o site saía.

**Se o site parecer ter voltado no tempo, confira essa configuração antes de
procurar o erro no código.**

### O workflow precisa de `actions: read`

O `deploy-pages` consulta a API de artefatos para achar o pacote que o
`upload-pages-artifact` acabou de enviar. Declarar um bloco `permissions`
zera todo escopo não listado — e sem `actions: read` essa consulta é
recusada.

A armadilha é a mensagem: a ação relata a recusa como **"No artifacts named
github-pages were found for this workflow run"**, embora o passo anterior
registre o envio com sucesso e um ID de artefato. Procura-se o erro no
pacote, que está certo, em vez de na permissão.

Numa execução sadia, o registro mostra `Found 1 artifact(s)` antes de criar
a publicação. Se essa linha não aparecer, confira as permissões no topo do
registro, no grupo `GITHUB_TOKEN Permissions`.

### Nunca reexecute uma publicação que falhou — dispare uma nova

O `upload-pages-artifact` envia um artefato chamado `github-pages`. Numa
reexecução ele envia outro, com o mesmo nome, e o da tentativa anterior
continua lá. O `deploy-pages` então recusa:

    Multiple artifacts named "github-pages" were unexpectedly found for this
    workflow run. Artifact count is 2.

A partir daí a execução nunca fica verde, por mais que se insista. O
caminho é disparar uma execução **nova** — um commit, ou *Run workflow* na
aba Actions.

Vale saber também que a publicação pode falhar por corrida: o artefato é
enviado e a consulta acontece algumas centenas de milissegundos depois,
às vezes antes de o registro propagar. O sintoma é `Found 0 artifact(s)`
logo após uma linha dizendo que o envio foi bem-sucedido. Aí é só disparar
de novo — execução nova, não reexecução.

### Só a main publica

Até dezembro de 2026 a branch `claude/happy-ride-mp97bp` também tinha um
workflow que publicava o `docs/` dela no mesmo endereço. As duas disputavam:
quem desse push por último sobrescrevia o site da outra, sem erro visível.
Aquela branch foi apagada em 3 de dezembro de 2026 (ver abaixo).

### Três regras que existem por causa de acidentes reais

1. **A raiz do domínio é o site pessoal.** Um push em `main` já derrubou o site
   e colocou o portal de documentos, sem senha, no endereço principal. O
   workflow hoje barra o deploy se `docs/index.html` não for o site pessoal.

2. **Toda ferramenta em `/app/` tem que carregar `gate.js`.** O workflow confere
   arquivo por arquivo e barra o deploy se faltar em algum. Confere também o
   `docs/CNAME`, sem o qual o domínio deixaria de apontar para cá.

3. **Cuidado ao apagar blocos de CSS.** Uma reestruturação do rodapé apagou
   junto os blocos `.levar` e `.heroi__monograma`, e a regressão ficou no ar por
   dias — o site continuava sendo o site, o gate continuava aplicado, e nenhuma
   trava pegou. Não existe verificação automática para isso. Ao mexer em
   `style.css`, confira o diff inteiro, não só o trecho que você queria mudar.

### A branch antiga do site — apagada, e o que isso ensinou

`claude/happy-ride-mp97bp` foi apagada em 3 de dezembro de 2026. Tinha
ficado para trás — sem o formulário de então, com as fontes antigas e o rodapé
sem hierarquia —, de modo que servi-la seria uma regressão. A ponta dela era
o commit `25228e8705159fe55d67315b4cfc32dbe0bc986b`, se um dia for preciso
consultá-la.

**Apagar a branch tirou o site do ar.** Mesmo com a origem já em "GitHub
Actions", o Pages continuava ligado àquela branch: a tela de branches
recusava apagá-la com um genérico *"Branch could not be deleted"*, sem
motivo. Pelo terminal (`git push origin --delete`) a exclusão passou, e o
GitHub desligou o Pages — o domínio passou a responder *"Site not found ·
GitHub Pages"*. Foi preciso, em Settings → Pages, escolher de novo "GitHub
Actions", recolocar o domínio em *Custom domain*, marcar *Enforce HTTPS* e
disparar uma publicação nova.

Duas lições:

- **Uma recusa da tela ao apagar uma branch é um aviso.** Antes de forçar
  pelo terminal, descubra o que a prende.
- **O domínio, com Actions, vive em Settings → Pages, não no `docs/CNAME`.**
  O arquivo continua necessário e conferido pelo workflow, mas não basta
  para recolocar o domínio quando o Pages é religado.

### Conferência automática e monitoramento

- **`fonte/conferir_site.py`** roda no deploy (`pages.yml`) e em todo PR
  (`conferir.yml`). Para tudo se achar link ou âncora interna quebrada,
  imagem ou arquivo local que não existe, classe do HTML sem estilo no
  `style.css` (nem uso no `main.js`) ou página sem título, descrição ou
  endereço canônico. Classe sem estilo de propósito vai na lista
  `SEM_ESTILO` do script, com o motivo. Rode antes de abrir um PR:
  `python fonte/conferir_site.py`.
- **`monitorar.yml`** roda a cada hora: confere se o site abre e se a agenda
  (Apps Script) responde com `"ok":true`. Se falhar, abre uma issue com a
  etiqueta `monitor`, atribuída ao Caio (o GitHub avisa por e-mail); enquanto
  continuar com problema, só comenta na mesma issue; quando volta, fecha
  sozinha. **O GitHub desliga agendamentos de repositório sem commit há 60
  dias** — se o site ficar parado, reative em Actions → "Monitorar site e
  agenda".

### A branch padrão é a main — e por que isso importa

Até 3 de dezembro de 2026 a branch padrão era `claude/upbeat-turing-3vrkd4`,
uma sobra antiga. Isso escondia o botão *Run workflow* da aba Actions, que
só aparece quando o workflow **da branch padrão** tem `workflow_dispatch`.
Foi trocada para `main` em Settings → General → Default branch.

**Se um push não publicar, dispare à mão.** Logo depois de religar o Pages,
um commit enviado à `main` chegou ao repositório e o workflow não rodou; a
publicação só saiu pelo *Run workflow*. A causa não foi identificada — no
push seguinte, feito do mesmo jeito, o workflow rodou normalmente. Se uma
alteração não aparecer no domínio, confira na aba Actions se houve execução
para o commit e, se não houve, use *Run workflow*.

---

## 2. Domínio e DNS — já configurado

No **Registro.br**, zona do `caiowandenkolk.com.br`:

| Tipo | Nome | Valor |
|---|---|---|
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| CNAME | `www` | `<usuário>.github.io.` |

Os quatro registros `A` são obrigatórios — o GitHub usa os quatro para
redundância. No Registro.br o ponto final do CNAME é exigido, e é preciso clicar
em **SALVAR ALTERAÇÕES** para a zona ser publicada (uma vez os registros ficaram
preenchidos na tela sem terem sido salvos).

O HTTPS está ativo, com certificado emitido pelo GitHub, e **Enforce HTTPS**
marcado.

O endereço canônico é **sem `www`**. O `www` funciona, mas redireciona — então
sempre divulgue `caiowandenkolk.com.br`, não `www.caiowandenkolk.com.br`, para
não gastar um salto a mais em cada visita.

> Se um dia o domínio canônico virar `www`, atualize junto: `CNAME`,
> `<link rel="canonical">` e `og:url` do `index.html`, `robots.txt` e
> `sitemap.xml`. Os cinco precisam apontar para o mesmo endereço, senão o Google
> indexa versões duplicadas.

---

## 3. Identidade visual

Paleta e tipografia ficam concentradas no `:root` de `assets/css/style.css`.
Alterar as variáveis muda o site inteiro de forma consistente.

**Paleta "Azul da foto e mel"** (10 de dezembro de 2026). O Caio escolheu,
entre 122 opções, a 57, "Índigo e mel" (antes chegou a escolher a 95, "Telha
escura e mel"), e pediu para trocar o índigo pelo azul do fundo do retrato de
terno, para a primeira tela do desktop ficar num tom só. O azul foi medido na
própria foto (média das laterais, `#283b52`). Substituiu a areia, preto e ouro
derivados do impresso. Se o retrato mudar, vale medir o fundo de novo:

```css
--areia:#faf8f5;      /* fundo geral */
--ouro-veu:#f1eadf;   /* cartões e fundos suaves */
--principal:#283b52;  /* azul da foto: botões, bloco de agendar, agenda */
--ouro-medio:#d79942; /* mel: destaque (bloco Localização), só com texto escuro */
--ouro:#8a5a1c;       /* mel escuro: textos, links e destaques */
--tinta:#1c2633;      /* títulos (azul-noite) */
```

O mel puro (`#d79942`) é claro demais para letra branca ou para texto sobre
o fundo; por isso existe o mel escuro, para texto. Todos os pares de texto e
fundo passam do mínimo de contraste (4,5:1). As variáveis `--ouro-*` mantêm o
nome da identidade anterior.

**Imagem de compartilhamento** (`assets/img/capa.jpg`, 1200 × 630, a que
aparece quando o link é mandado no WhatsApp ou nas redes): logo, nome,
especialidade, CRM, RQE e endereço à esquerda, no fundo areia, e o retrato
de terno à direita. Foi montada como página HTML com as fontes do site,
fotografada com o Edge em modo headless e convertida para JPG. O endereço
no `og:image` leva `?v=2`: WhatsApp e redes guardam a imagem pelo
endereço, e mudar o número força a troca. Ao refazer a capa, suba o número.

**Logo:** as iniciais CW em azul com uma pincelada mel correndo por baixo,
a ideia de movimento (opção 55A, escolhida pelo Caio em 10 de dezembro de
2026, entre centenas de rascunhos). Está em `assets/img/logo-cw.svg` e
aparece no cabeçalho e no rodapé (`.marca__logo`), na página `/links/`
(`.bio__logo`) e na 404. As letras são o contorno da fonte *Centaur*
(Monotype, instalada com o Office), convertido em desenho: o SVG não
depende de fonte nenhuma. O `favicon.svg` e o `apple-touch-icon.png`
(180 × 180, gerado com o Edge em modo headless a partir do mesmo desenho)
usam a mesma marca sobre o fundo areia. Se o logo mudar, refaça os três.

**Tipografia:** duas famílias só: *Source Serif 4* nos títulos e no nome da
marca, *DM Sans* no texto e nos controles (pesos 400–600, 37 KB). A DM Sans
substituiu a *Source Sans 3* em dezembro de 2026, escolhida pelo Caio numa
comparação com Lato e Figtree: é mais moderna e mais larga, e os parágrafos
ficam cerca de uma linha mais longos. A *Cormorant Garamond*, que
desenhava o nome da marca, saiu em dezembro de 2026 (o logo novo já é
desenho, não fonte). A variável `--serif-marca` ficou e aponta para a
Source Serif. Os dois `@font-face` estão num `<style>` no `<head>` de cada
página (fonte, 404 e links), não num CSS à parte: um arquivo a menos
bloqueando a primeira pintura.

Quatro detalhes que não são óbvios:

- **As fontes são hospedadas aqui**, em `assets/fonts/`, e não carregadas do
  Google Fonts. Isso evita que cada visita ao site informe o Google.
- **Só o subconjunto `latin` está incluído.** Foi verificado caractere a
  caractere que nada no site cai fora dele. Se um dia entrar um texto com
  caractere incomum, ele cairá numa fonte do sistema sem aviso — foi o que
  aconteceu com a seta `→`, que acabou substituída por um SVG.
- **A Source Serif teve a faixa de peso recortada para 400–600**, o que a
  levou de 119 KB para 78 KB sem diferença perceptível. O eixo de tamanho
  óptico foi mantido de propósito: fixá-lo levaria o arquivo a 32 KB, mas
  os títulos grandes passariam a ser desenhados com a óptica de texto
  pequeno.
- **Não há itálicas.** Se alguém escrever `font-style: italic`, o navegador
  inclina a normal por conta própria, e o resultado é ruim numa serifa.
  A Source Serif declarada vai só até o peso 500: não use 600 nela.

Hoje as duas fontes somam cerca de **107 KB**. Elas bloqueiam a pintura do texto, de
modo que peso aqui custa mais que peso em imagem.

**Hierarquia de títulos:** o rodapé tem um `h2` oculto (`class="sr"`) que o
nomeia, e dois `h3` dentro. Isso existe para não pular níveis depois do
último `h2` da página. Ao mexer no rodapé, mantenha os níveis.

**Formas (dezembro de 2026).** A moldura dupla dourada do impresso saiu: o
site inteiro segue o desenho da primeira tela — blocos de canto arredondado,
sem borda, com sombra suave. Regras, todas no `:root`:

- **Dois raios:** `--raio` (16 px) em blocos, cartões, fotos, mapa e no botão
  do WhatsApp; `--raio-ctrl` (10 px) em botões, campos, ícones e controles da
  agenda. Não crie raio próprio.
- **Duas sombras:** `--sombra` em todo cartão claro; `--sombra-forte` só no
  que flutua (menu aberto, WhatsApp). Cartões brancos ficam sobre a areia.
- **Ícones:** um traço só, `stroke-width="1.7"`, em todos os ícones de linha
  (fonte, 404, links, `gerar.py`). Exceções: o WhatsApp, que é preenchido, e
  os pontos de 2.2.
- **Marcadores** de lista são pontos mel, não losangos.
- **Títulos de seção** (`--t-secao`) vão de 26 a 34 px.
- **Fotos:** `sobre.jpg/webp` foi tratada para ficar com a luz do retrato de
  terno (um pouco mais quente e contrastada). Há versões menores
  (`sobre-800.webp`, `retrato-600.webp`) escolhidas pelo `srcset`.
- **Páginas internas** abrem com uma faixa areia-escura de ponta a ponta
  (barra "Início", rótulo, título e uma frase); o conteúdo fica sobre a areia.
  Toda seção precisa de título (`h2`) além do rótulo. A faixa é o `::before`
  de `.secao__intro` (ou `.sobre__nome`) em `.pagina`.
- **Dúvidas:** a pergunta aberta ganha fundo mel claro e a resposta entra com
  uma animação curta. **Formação** (Sobre) é uma linha do tempo com o ano à
  esquerda (`.credenciais--anos`).
- **Blocos da primeira tela** sobem 3 px ao passar o mouse (só no computador
  e só para quem não pediu menos movimento).
- **Contraste:** todo texto passa de 4,5:1; o placeholder dos campos é
  `#6e6a63` e os dias sem horário da agenda, `#97907f` (3:1, porque não são
  clicáveis).

**Herói e navegação rápida no celular.** Até 760 px de largura, a primeira
tela é uma coluna só, pensada para caber sem rolar num celular comum (testado
em 390 × 664), no desenho de um exemplo que o Caio mandou: foto de ponta a
ponta, sem moldura, colada ao cabeçalho (a de jaleco, `sobre.jpg`, a mesma da
seção Sobre, que por isso some da seção no celular; no desktop continua o
retrato de terno), título e três atalhos
como botões grandes, preenchidos e arredondados, o último escuro
(`nav.atalhos`, dentro do herói no `index.html`; "Atalhos" no
`style.css`). O rótulo, o texto de apoio e os selos com CRM e RQE vêm logo
abaixo. Em dezembro de 2026 ficou combinado acertar primeiro o layout e só
depois rever cores e identidade visual; a paleta foi escolhida depois (acima).
O botão "Agendar consulta"
do herói não aparece no celular, porque o terceiro atalho leva ao mesmo
lugar. Os atalhos: *Formação* (`#sobre`), *Quando procurar* (`#atuacao`) e
*Agendar consulta* (`#agendar`). No desktop o segundo diz "Quando procurar
um reumatologista"; no celular o fim fica escondido (`.atalho__extra`), porque
em duas linhas o botão de agendar sairia da primeira tela num celular de
375 × 667. Se um desses IDs mudar, o
atalho tem que mudar junto. Enquanto os atalhos estão na tela, o botão
flutuante do WhatsApp se recolhe, para não cobrir o último (`main.js`). O
desktop tem o seu próprio desenho (abaixo).

**Páginas.** Desde dezembro de 2026 cada seção é uma página própria, com
endereço, título e descrição seus, para o Google mostrar cada assunto
separadamente (antes era uma página só, e as "telas" eram `#endereços`):

| Página | Seção na fonte |
|---|---|
| `/` | herói (`#topo`) — só a primeira tela |
| `/quando-procurar/` | `#atuacao` |
| `/consulta/` | `#consulta` |
| `/sobre/` | `#sobre` |
| `/duvidas/` | `#duvidas` |
| `/localizacao/` | `#contato` |
| `/agendar/` | `#agendar` |

Para mexer no site, **edite `fonte/site.html` e rode `python fonte/gerar.py`**;
faça o commit da fonte e das páginas geradas juntas. Não edite os HTML de
`docs/` direto (menos `404.html` e `links/index.html`, que não são gerados). O
deploy roda `python3 fonte/gerar.py --conferir` e para se `docs/` estiver
desencontrado da fonte.

O gerador faz, em cada página: troca links `#id` de seção pelo endereço da
página (`#agendar` → `/agendar/`, `#topo` → `/`), deixa `assets/` absoluto,
marca no menu do cabeçalho o item da página (`aria-current`), põe a barra
"← Início" no topo das páginas internas e, no fim delas, um bloco
`.seguir` com o assunto seguinte ("Próximo: …", na ordem das seções e com o
nome do menu do cabeçalho) e o botão "Agendar consulta" — Localização leva só
o convite para agendar, e a página de agendar não leva o bloco; usa o título e a descrição de
`data-titulo` e `data-descricao` da `<section>` (em `<title>`, descrição,
canônico e Open Graph) e escreve o `sitemap.xml`. Os dados estruturados (JSON-LD)
ficam só na inicial. Uma seção nova precisa de `data-pagina`, `data-titulo` e
`data-descricao`; o gerador para com erro se faltar.

Links antigos, do tempo da página única (`caiowandenkolk.com.br/#agendar`),
levam à página nova por um script curto no `<head>` da inicial. O rodapé
aparece em todas as páginas.

No celular, a inicial mostra o herói com um menu logo abaixo do cabeçalho
(`nav.menu-inicio`) para os assuntos que não estão nos botões grandes: "Como é
a consulta", "Perguntas frequentes" e "Localização e contato". A ideia veio de
luiz-adsuara.com.br, que o Caio mandou como exemplo.

**Menu do cabeçalho (dezembro de 2026).** Ordem e nomes escolhidos pelo
Caio: Formação · Quando procurar (com as doenças) · Como é a consulta ·
Perguntas frequentes · Localização · Agendar. Não há "Início": o logo já leva
à inicial. As seções da fonte seguem a mesma ordem, para o "Próximo" do fim
das páginas andar como o menu. Com esses nomes o menu só cabe numa linha a
partir de 1280 px; abaixo disso vira o botão de menu, e o cabeçalho é um pouco
mais largo que o conteúdo (até 1280 px). Rótulo novo mais longo: confira em
1280 px se o nome "Caio Wandenkolk" não fica espremido.

**Submenu de Quando procurar.** Dois grupos, como o Caio pediu em dezembro
de 2026: primeiro, sem título, os motivos (investigação de dores e sintomas,
FAN positivo, segunda opinião, visitas hospitalares), que levam aos cartões de
`/quando-procurar/`; depois de uma linha, "Doenças" (título só visual,
`.nav__rotulo`), das mais procuradas às menos frequentes. No menu a página de
espondilite aparece como "Espondiloartrites". Quem chega por um link para um
cartão (`#fan-positivo`) vê o bloco já revelado, sem a animação de entrada: o
`main.js` revela e rola de novo, senão o cartão ficava sob o cabeçalho.

**Desktop: primeira tela em blocos.** A
primeira tela segue um exemplo que o Caio mandou: um cartão grande com o
rótulo "Reumatologista · Av. Paulista, São Paulo", título, texto, "Formação" e
o retrato de terno; ao lado, "Agendar consulta" (escuro) e "Localização e
contato" (dourado); embaixo, "Quando procurar um reumatologista", "Como é a
consulta" e "Perguntas frequentes", com subtítulo. São os
mesmos seis links dos atalhos e do menu da inicial do celular: cada
`<li class="ir ir--…">` ganha o seu lugar numa grade de 12 colunas ("Herói do
desktop" no `style.css`). Os `<nav>` e `<ul>` em volta são *subgrades*
(`grid-template-columns: subgrid`) que cobrem a grade toda sem pegar clique;
não use `display:contents` ali, que faz alguns leitores de tela deixarem de
anunciar o menu e a lista. Botão do herói e selos não aparecem ali; CRM e RQE
seguem no rodapé. O rótulo aparece desde dezembro de 2026 (para a primeira
tela dizer a especialidade); para a fileira de baixo continuar cabendo em
1366 × 768, o texto do cartão tem 36 px de folga no topo e a segunda linha da
grade, no mínimo 112 px. Testado em 1366 × 768 (a primeira tela cabe
inteira), 1280, 1110 e 900 px.

**Menu das doenças (dezembro de 2026).** Ao lado de "Quando procurar" no
cabeçalho há um botão com seta que abre a lista das doenças acompanhadas
(`.nav__grupo` / `.nav__sub`). Cada item leva ao cartão da doença em
`/quando-procurar/#<id>`, que ganha um contorno mel quando é o destino
(`:target`). No computador a lista também abre ao passar o mouse; no menu
recolhido ela abre pelo botão e o menu inteiro rola por dentro, com os botões
flutuantes escondidos enquanto ele está aberto. A página "Quando procurar" tem
dois grupos: "Doenças que acompanho" e "Outros motivos para a consulta". **Para
incluir uma doença:** crie o cartão (`<article class="condicao" id="...">`) no
`fonte/site.html` e o item correspondente na lista do menu, com o mesmo id.
Os links do submenu são absolutos (`/quando-procurar/#id`) de propósito: o
gerador só converte `href="#secao"` de seções, e o nome curto da seção vem do
primeiro link do menu. Os textos são informativos, sem promessa de resultado
(seção 7). Quando cada doença ganhar página própria, basta trocar o destino.

**Páginas de doença (`/doencas/<doenca>/`).** Todas as 15 doenças do menu
têm página própria (Sjögren, miopatias e vasculites desde o PR #22; as outras
12 desde dezembro de 2026). Os ids das seções começam com `pg-` (exceto as três
primeiras), para não repetir os ids dos cartões de "Quando procurar". Cada uma é uma
`<section ... data-pagina="doencas/<slug>" data-grupo="doenca">` no fim do
`fonte/site.html`; o `gerar.py` as publica fora da sequência "Próximo", com
"← Quando procurar" no topo e "Ver todos os motivos para a consulta" no fim,
e as inclui no sitemap. O cartão da doença em "Quando procurar" ganha o link
"Saiba mais" (`.condicao__mais`) e o item do menu aponta para a página. O
texto segue um roteiro fixo (o que é, sintomas, diagnóstico, tratamento,
quando procurar), em linguagem simples, **resumindo revisões publicadas e
indexadas no PubMed** (NEJM, Lancet, BMJ, Nature Reviews), listadas no fim com
DOI e link do PubMed, mais o aviso de que o conteúdo não substitui a consulta
e a data da revisão do texto. Ao criar uma página nova, siga o mesmo roteiro e
revise o texto a cada um ou dois anos.

**Cabeçalho que encolhe (dezembro de 2026).** Ao rolar, o cabeçalho passa de
92 para 70 px no computador e de 76 para 62 px no celular, com o logo menor.
O `main.js` usa dois limites (encolhe depois de 40 px de rolagem, volta antes
de 4 px): com um limite só, a página subia ao encolher e o cabeçalho piscava.

**Rodapé (dezembro de 2026).** Faixa de 5 px no topo com as cores do logo (o
azul `#283b52` das letras e o mel da pincelada), traço mel sob os títulos e
ícones no mesmo traço do site para endereço, estacionamento, telefones,
e-mail e horários. O e-mail não quebra de linha, a não ser em telas de até
380 px, onde não caberia.

**Foto do celular na inicial.** A altura é `clamp(200px, 32svh, 300px)`. Com
35svh, quando o "Próximo horário" carregava, o botão "Agendar consulta"
crescia e passava da borda numa tela de 390 × 664.

---

## 4. Indexação — liberada em 5 de dezembro de 2026

O site ficou com a indexação bloqueada de propósito até o lançamento. Em
5 de dezembro de 2026 o bloqueio saiu:

- `index.html` leva `<meta name="robots" content="index, follow">`;
- `robots.txt` bloqueia só `/app/` e aponta o `sitemap.xml`.

**Mantenha o `Disallow: /app/`.** São as ferramentas clínicas de uso
interno; cada uma também leva `noindex`, injetado no deploy.

Se um dia for preciso tirar o site das buscas de novo, volte o `index.html`
para `noindex, nofollow` e o `robots.txt` para `Disallow: /` — mas, para
páginas já indexadas, o `noindex` precisa ser lido antes do bloqueio do
`robots.txt`: com `Disallow: /` o Google deixa de visitar e nunca vê o
`noindex`. Bloqueie primeiro pelo `noindex`; o `robots.txt` só depois que as
páginas tiverem sumido da busca (o Search Console tem a remoção temporária).

**Não mexa no `noindex` de `links/index.html`.** O dele é permanente e
intencional: aquela página não deve disputar as buscas com a página principal.
Ela leva `noindex, follow`, que continua transmitindo autoridade para o site.

---

## 5. Google

### Search Console

Configurado em 5 de dezembro de 2026, como propriedade do tipo **Domínio**
(`caiowandenkolk.com.br`), na conta Google do médico.

- **A verificação é por um registro TXT na zona DNS, no Registro.br. Não o
  apague** — sem ele a propriedade deixa de ser verificada. Ele já estava lá
  de uma tentativa anterior, e o Search Console verificou sozinho.
- **Numa propriedade de Domínio, o sitemap se envia com o endereço completo**:
  `https://caiowandenkolk.com.br/sitemap.xml`. Só `sitemap.xml` dá "Endereço
  do sitemap inválido". Enviado, com status "Sucesso".
- **O site já estava no índice antes do lançamento**, como "Indexada, mas
  bloqueada pelo robots.txt": o Google conhecia o endereço por links externos,
  mas o `Disallow: /` o impedia de ler a página — e, portanto, de ver o
  `noindex`. Nesse estado o resultado aparece sem descrição. Depois de liberar,
  foi pedida a indexação em *Inspeção de URL*; o aviso some quando o Google
  voltar a ler a página.

Expectativa realista: um site institucional novo não disputa buscas genéricas
como "reumatologista São Paulo", dominadas por portais de agendamento. Ele
aparece bem é para quem busca **o nome**, e aí é determinante que seja o
primeiro resultado, acima dos agregadores.

### Títulos, descrições e textos para a busca

Regras combinadas em dezembro de 2026, depois de uma revisão completa do site:

- **Título da aba (`data-titulo`) com até uns 65 caracteres:** o Google corta
  o resto. Páginas de doença seguem "Doença: sintomas e tratamento —
  Reumatologista em SP"; as outras, "Assunto — Dr. Caio Wandenkolk[,
  reumatologista]".
- **Descrição (`data-descricao`) com até 155 caracteres,** terminando, nas
  doenças, com "Reumatologista na Av. Paulista, São Paulo/SP." (ou "em São
  Paulo/SP.", se faltar espaço).
- **"Reumatologista" escrito no texto visível,** não só no título da aba: no
  rótulo da primeira tela, no título de Quando procurar ("Quando procurar um
  reumatologista"), no subtítulo da marca ("Reumatologia · Doenças autoimunes
  e saúde osteomuscular") e no registro do rodapé.
- **Cada lugar com um nome só,** o do menu: Formação, Quando procurar, Como é
  a consulta, Perguntas frequentes, Localização. Vale para atalhos da
  inicial, página de links e títulos.
- **Tom:** "você" (nunca "te"); primeira pessoa no que é do médico ("Atendo
  por teleconsulta") e "o consultório" no que é administrativo ("O
  consultório informa o valor").

### A busca pelo próprio nome

Em dezembro de 2026, a busca por "Caio Stecca Wandenkolk" trazia a Rede
D'Or, o Escavador e o Dr. Consulta acima do site. Dois motivos: são sites
com anos de autoridade, e o site não trazia o nome civil em lugar nenhum.
Desde 7 de dezembro, o nome completo está no rodapé (responsável técnico) e
como `alternateName` no JSON-LD, e o `sameAs` declara o Instagram e o Lattes.

O perfil da Rede D'Or **não** foi declarado no `sameAs`: ele cita o Hospital
Bartira, em Santo André, e os dados precisam ser conferidos antes. Declarar
um perfil como oficial diz ao Google que tudo nele é do médico.

**Dr. Consulta.** Havia ali um perfil público, de um cadastro antigo, de
quem nunca atendeu pela rede, dizendo "Não especialista" — informação
errada, porque há RQE. Em 7 de dezembro de 2026 foi pedida a exclusão do
perfil e a eliminação dos dados, com base na revogação do consentimento
(LGPD, art. 18, VI e IX). Sem resposta até 21 de dezembro, reenviar citando
a data do primeiro pedido. Depois da exclusão, se o resultado continuar na
busca, usar *Remover conteúdo desatualizado*
(`search.google.com/search-console/remove-outdated-content`).

### Perfil da Empresa no Google

**Criado em dezembro de 2026.** Em 08/12 já aparecia no Google Maps como
"Dr. Caio Wandenkolk", com o botão de avaliar e sem avaliações.

É o que gera a estrela, o painel lateral e o link de avaliação. É separado do
site e gratuito. Os dados precisam bater **exatamente** com os do site e com o
JSON-LD do `index.html`:

| Campo | Valor |
|---|---|
| Nome | `Dr. Caio Wandenkolk` |
| Categoria principal | `Reumatologista` |
| Endereço | `Av. Paulista, 1048 — 18º andar, Bela Vista, São Paulo/SP, 01310-100` |
| Telefone principal | `(11) 99455-8543` — o `(11) 3382-1525` é também o telefone da Clinovi, e repeti-lo como principal no mesmo endereço arrisca o Google tratar os dois perfis como duplicata. Pode entrar como telefone adicional |
| Site | `https://caiowandenkolk.com.br` |
| Horário | Terça 14h–20h; quinta 15h–20h |

**Duas armadilhas:**

1. **O nome do perfil é só "Dr. Caio Wandenkolk".** Acrescentar especialidade,
   bairro ou palavra-chave ao nome viola as diretrizes do Google e é uma das
   causas mais comuns de suspensão de perfil médico. A especialidade vai no
   campo Categoria. Muita agência recomenda o contrário — está errado.

2. **A verificação por vídeo é o ponto difícil**, porque a sinalização do prédio
   diz "Clinovi", não o nome do médico, e o Google exige ver sinalização
   permanente com o nome do negócio. Mitigam: nome no diretório do prédio ou na
   porta do consultório, carteira do CRM em close, receituário timbrado, acesso
   a áreas restritas. O vídeo tem que ser um take contínuo e sem edição.

Antes de criar, alinhar com a Clinovi: eles provavelmente já têm perfil próprio
no mesmo endereço (o que é previsto e permitido), podem já ter criado um em nome
do médico — duplicata gera suspensão — e a recepção pode receber a ligação de
verificação.

---

### Estatísticas de visitas (GoatCounter)

Escolhido em dezembro de 2026 por não usar cookies nem guardar IP: não
precisa de aviso de cookies. Os termos aceitam "small-to-medium business"
no plano gratuito (sem limite numérico; doação opcional). Os dados ficam na
Hetzner (Finlândia e Alemanha) — citar na política de privacidade, quando
ela for feita, junto com a finalidade (contar visitas por página e origem).

Ligado em 11 de dezembro de 2026, conta `caiowandenkolk` (painel em
caiowandenkolk.goatcounter.com, login do Caio). O código fica em
`GOATCOUNTER` no `fonte/gerar.py`: todas as páginas geradas ganham o script
no `<head>`; vazio, nada é carregado. A página de links (`/links/`) não é
gerada e tem o script colado à mão — se trocar o código, troque lá também.
A 404 fica sem contagem. Visitas de `localhost` não contam.

## 6. Instagram

Perfil: [@drcaiowandenkolk](https://www.instagram.com/drcaiowandenkolk/).

Vinculado em dois lugares no site: o cartão em `links/index.html` (com
`rel="me"`, que declara formalmente a reciprocidade do perfil) e o `sameAs` do
JSON-LD em `index.html`, que é o que faz o Google tratar site e perfil como a
mesma entidade. Esse vínculo só passa a valer quando o `noindex` sair.

O campo **Site** da bio deve apontar para `caiowandenkolk.com.br/links`,
**sem o `www`**.

A bio precisa trazer **CRM-SP 197983** e **RQE 139762** — o CFM exige
identificação em qualquer meio de divulgação, incluindo redes sociais, e o
CRM-SP fiscaliza Instagram. O campo *Nome* (não a bio) é o único indexado pela
busca do Instagram, por isso "Reumatologista" fica lá.

---

## 7. Conformidade com o CFM

A publicidade médica é regulada pela Resolução CFM nº 2.336/2023 (que
substituiu a 1.974/2011) e pelo Código de Ética Médica.

- **Junto do CRM e do RQE, a palavra "médico" e a especialidade:** no site
  aparece "Médico reumatologista · CRM-SP 197983 · RQE 139762" (rodapé, selos
  do herói e página de links), e as páginas de doença terminam com a
  assinatura "Texto escrito e revisado pelo Dr. Caio Wandenkolk, médico
  reumatologista (CRM-SP 197983 · RQE 139762), em …". Os números usam espaço
  que não quebra (`&nbsp;`), para não se separarem da sigla.

- **Obrigatório:** nome, especialidade e CRM (com RQE) visíveis em todo
  material — site, página de links e redes sociais.
- **Vedado:** divulgar preços, descontos ou condições de pagamento.
- **Vedado:** fotos de "antes e depois", depoimentos de pacientes e imagens que
  sugiram resultado garantido.
- **Vedado:** garantir resultados, prometer cura ou alegar superioridade sobre
  colegas.
- **Recomendado:** tom informativo e educativo, sem autopromoção sensacionalista.

### Duas ressalvas específicas sobre avaliações

**Não trazer avaliações para dentro do site.** Avaliações vivendo no Google são
uma plataforma de terceiro, fora do controle editorial do médico — situação
diferente e amplamente praticada. Embutir depoimentos em
`caiowandenkolk.com.br` transforma o conteúdo em material publicitário próprio,
que é exatamente o que a resolução veda. **Não construir bloco de depoimentos**
sem parecer do CRM-SP.

**Ao responder uma avaliação no Google, não confirmar que a pessoa é paciente**
nem mencionar qualquer informação clínica. A resposta é pública: "foi um prazer
te acompanhar no tratamento" já é quebra de sigilo. A resposta segura é curta e
genérica — *"Agradeço o retorno."*

Pedir ativamente avaliações é zona cinzenta (pode configurar captação de
clientela). Confirmar com o CRM-SP antes de montar qualquer rotina.

---

## 8. Ferramentas clínicas (`/app/`)

Uso interno, publicadas junto ao site. **O código está no repositório privado
`ferramentas-clinicas`**, que tem o seu próprio README; aqui fica só o resumo.


| Endereço | Ferramenta |
|---|---|
| `/app/` | Portal com o menu das ferramentas |
| `/app/documentos_ambulatorio.html` | Relatório, receitas, exames, vacinas, atestado |
| `/app/laudo_imunobiologicos.html` | Laudo de imunobiológicos (DUT 65/ANS) |

Não são indexadas: cada arquivo tem `noindex` e o `robots.txt` bloqueia `/app/`.

### Acesso por senha

Todas passam por uma tela de senha (`portal/gate.js` no `ferramentas-clinicas`), que guarda apenas o
hash SHA-256 — nunca a senha. O acesso vale 12 horas por navegador.

Para trocar: entre em `/app/`, use **"Gerar hash de uma nova senha"** no rodapé,
cole o valor em `HASH_SENHA` dentro de `portal/gate.js`, no `ferramentas-clinicas`, e faça o commit.

É uma porta, não um cofre: como o site é estático, quem abrir o código-fonte vê
o conteúdo sem digitar a senha. Ela impede o uso casual por quem esbarre no
endereço. Isso é proporcional ao risco, porque **nenhum dado de paciente é
publicado** — o que se preenche fica só no navegador (localStorage) e nunca é
enviado ao servidor. Para proteção real seria preciso trocar de hospedagem
(Cloudflare Access, Netlify com senha).

### Atualizar as ferramentas

Um commit na `main` do `ferramentas-clinicas` avisa este repositório
(segredo `SITE_TOKEN`, lá), que se publica de novo e as põe em `/app/` com
`noindex` e a tela de senha, sem tocar no resto do site.

**As duas chaves (`FERRAMENTAS_TOKEN` aqui, `SITE_TOKEN` lá) são a mesma chave
de acesso do GitHub**, a *publicacao-site* (fine-grained, criada em 08/12/2026,
sem vencimento, "Contents: Read and write" só nestes dois repositórios). Se
ela for apagada ou regenerada sem atualizar os segredos, as mudanças nas
ferramentas param de chegar ao site e o push na `main` daqui falha na etapa
"Buscar as ferramentas clínicas" — o site continua no ar com a última versão.
Para trocar: GitHub → Settings → Developer settings → Fine-grained tokens →
*publicacao-site* → Regenerate, e colar o novo valor nos dois segredos.

**As ferramentas precisam continuar em `caiowandenkolk.com.br/app/`.** Elas
guardam no navegador (localStorage) os dados do médico, exames e receitas
personalizados, perfis de pacientes e laudos salvos, e isso fica preso ao
endereço: mudar de domínio ou subdomínio faz tudo sumir da vista.

A coleta de dados da pesquisa de adesão ao tratamento está no repositório
privado `pesquisa-adesao` e não é publicada.

O laudo para convênio foi aposentado em outubro de 2026: era uma cópia de junho
do mesmo gerador, parada desde então. O que ela tinha de próprio — o cálculo do
ASDAS, a função pulmonar nas demais doenças e a duração do tratamento — foi
levado para o laudo principal antes de a cópia sair do ar.

---

## 9. Agendamento pelo site

**Desde 8 de dezembro de 2026, o paciente marca a consulta no próprio site,
e a agenda é um Google Agenda do consultório.** A Clinovi não participa mais
do agendamento (o histórico está na seção 10).

### Como funciona

- A seção `#agendar` (página `/agendar/`, fonte em `fonte/site.html`) tem uma tela em três etapas: tipo
  de consulta, dia e horário (calendário); dados do paciente; confirmação.
  O código está em `docs/assets/js/main.js` (bloco "Agenda em etapas") e o
  visual no fim de `docs/assets/css/style.css`.
- Os horários livres e a marcação vêm de um **Apps Script**,
  `agenda-google.gs` na raiz deste repositório, instalado como projeto
  **"Agenda do site"** em script.google.com, na conta Google do consultório.
  O endereço publicado (termina em `/exec`) está em `URL_AGENDA`, no início
  do bloco da agenda em `main.js`.
- O script usa a agenda **"Consultório — Agendamentos"**, que ele mesmo criou
  nessa conta. Os horários de atendimento são fixos no script (`GRADE`:
  terça 14h–20h, quinta 15h–20h, consultas de 1 hora). O site mostra as
  próximas 8 semanas (`SEMANAS`) e não aceita marcar com menos de 4 horas de
  antecedência (`ANTECEDENCIA_HORAS`).
- **Qualquer evento nessa agenda tira o horário do site** em até 1 minuto:
  consulta marcada pelo site, consulta marcada por telefone, férias,
  congresso, feriado. Para liberar, basta apagar o evento. Compromissos em
  outras agendas da conta **não** bloqueiam.
- Ao marcar, o script cria o evento (título "Tipo — Nome", com nascimento,
  celular e e-mail na descrição), manda a confirmação ao paciente e um aviso
  para `contato@caiowandenkolk.com.br`. Todo dia às 9h, manda um lembrete a
  quem tem consulta no dia seguinte (só para consultas marcadas pelo site e
  que ainda existem na agenda). Os e-mails saem da conta do consultório; as
  respostas vão para o `contato`.
- **Melhorias de dez/2026 na agenda:** passos no topo do formulário
  (`.ag-passos`, marcados por `irPara` em `main.js`); confirmação com o
  resumo, endereço, estacionamento, o que levar e os botões "Adicionar à minha
  agenda" (arquivo `.ics` feito no navegador, função `convite`) e "Como
  chegar". A agenda já abria no primeiro dia livre.
- **A resposta do script fica 2 minutos guardada na aba** (`sessionStorage`,
  função `buscarAgenda`): a inicial usa a mesma resposta para mostrar
  "Próximo horário" no bloco "Agendar consulta", e a página de agendar abre
  mais rápido depois. Ao marcar uma consulta, a cópia é apagada.
- **Botão "Agendar consulta" fixo no celular** nas páginas internas (menos a
  de agendar), ao lado do WhatsApp; gerado por `gerar.py` (`AGENDAR_FIXO`) e
  escondido quando o bloco do fim da página ou o rodapé aparecem.
- Os tipos ficam em `TIPOS` no script: Primeira consulta, Retorno (sem custo
  em até 30 dias da última consulta paga, `semCusto: true`) e Seguimento
  (quando já passaram mais de 30 dias). As explicações que o paciente lê
  ficam em `TIPOS` no `main.js`.
- **Nenhum preço por escrito**, nem no site, nem na resposta do script, nem
  no evento ("particular"), nem no e-mail ao paciente. Decisão do Caio em
  dezembro de 2026: o valor de tabela afugentava pacientes, e alguns casos
  são cobrados mais barato. O e-mail de confirmação diz que o valor será
  informado pela equipe por WhatsApp antes da data, e Dúvidas diz o mesmo:
  **quem marca pelo site precisa receber essa mensagem.** O aviso de nova
  consulta que chega no `contato` traz o celular do paciente.
- Os feriados nacionais e de São Paulo, mais as vésperas de Natal e Ano
  Novo, entram na agenda como eventos de dia inteiro. **São lançados
  sozinhos**: no dia 1º de cada mês, a função `lancarFeriados` lança o ano
  corrente e o seguinte (os de 2028 entram em janeiro de 2027). As datas são
  calculadas em `feriadosDoAno`, inclusive as que dependem da Páscoa
  (Carnaval, Sexta-feira Santa, Corpus Christi). Para atender num feriado,
  apague o evento: cada ano é lançado uma única vez e fica anotado nas
  propriedades do script (`feriados-AAAA`), então o evento apagado não volta.
  2026 e 2027 vieram de uma lista fixa, usada até dezembro de 2026, e já
  estão anotados.
- **Feriado criado ou mudado por lei nova não entra sozinho.** Acrescente-o
  em `feriadosDoAno`, apague a anotação `feriados-AAAA` do ano em
  *Configurações do projeto → Propriedades do script* e rode `lancarFeriados`;
  os que já existem não se duplicam.

**Dados de saúde (LGPD):** nome, nascimento, celular e e-mail ficam só nos
eventos da agenda, na conta do consultório — que deve ter verificação em duas
etapas, e a agenda só deve ser compartilhada com a equipe. O site não guarda
nada; o texto sob o formulário diz isso ao paciente.

A única exceção é escolha do paciente: a caixa "Lembrar meu nome e e-mail
neste aparelho" (desmarcada de início) guarda só o nome e o e-mail no
`localStorage` do navegador dele (chave `agenda-dados`), na hora de confirmar.
Desmarcar a caixa apaga. Nada disso sai do aparelho além do envio normal.

### Ao alterar o script

Editar em script.google.com, salvar e ir em *Implantar → Gerenciar
implantações → lápis → Versão: Nova versão → Implantar*. **Criar uma
implantação nova muda o endereço**, e aí `URL_AGENDA` no `main.js` precisa
mudar junto. A função `instalar` pode ser rodada de novo sem duplicar nada
(recria o lembrete diário e o acionador mensal dos feriados, e lança os
anos que ainda não foram lançados). Os acionadores rodam o código salvo, não
a implantação: uma mudança só nos feriados ou nos lembretes vale ao salvar,
sem implantação nova.
`testarConsulta` mostra os dias livres sem marcar nada.

### Por que não a Clinovi

Em 7 de dezembro a Clinovi autorizou por escrito o uso dos endereços da
agenda online dela, e uma primeira versão desta mesma tela funcionou ligada à
Clinovi por um Apps Script intermediário. Foi abandonada no dia seguinte:
cada consulta à Clinovi levava de 12 segundos a mais de 1 minuto (marcar
exigia duas, então o paciente esperava até meio minuto no botão), e o tipo
Seguimento nunca apareceu na agenda online deles ("Não foram localizados
dias"), nem na página da própria Clinovi. O código dessa versão
(`agenda-clinovi.gs` e a página de teste) está no commit `d2a7bc5`.

Antes disso, de 4 a 7 de dezembro, a seção tinha um formulário de **pedido**
de agendamento gravado numa planilha (`planilha-pedidos.gs`, removido; o
formulário está no commit `7dfcc13`) e, em 7 de dezembro, um botão que abria
a agenda da Clinovi em outra aba — ela não pode aparecer dentro de outro
site (`frame-ancestors 'none'`).

---

## 10. A cobrança à Clinovi

A Clinovi vende um plano que inclui agendamento online integrado ao site do
médico. O plano está ativo desde **22 de setembro de 2026** e o recurso nunca
foi entregue.

Histórico, todo por WhatsApp com a mesma atendente:

- **05/10** — pedido feito. Foi solicitado incluir um código de contato
  administrativo do domínio, no Registro.br, e confirmar o endereço. **As
  duas coisas foram feitas no mesmo dia.**
- **16/10** — "está lista para o desenvolvedor incluir".
- **27/10** — "o desenvolvedor já está mexendo".
- **26/11** — "já cobrei novamente o desenvolvedor". E, importante: *"o
  paciente não tem um link específico para agendar, ou é pelo site do
  profissional, ou por ligação"*.
- **02/12** — cobrança por e-mail, para o endereço `contato`, pedindo uma
  data. Sem alternativas oferecidas, de propósito: quem paga pelo recurso
  completo não deve começar negociando um substituto.

**Duas coisas a vigiar.**

A primeira: pelo que eles pediram em 05/10 — acesso ao domínio — o modelo
deles parece ser *construir e hospedar o site do médico*. Mas já existe um
site aqui, servido pelo GitHub Pages nesse mesmo domínio. Se o desenvolvedor
executar a tarefa como "criar o site do Dr. Caio", o domínio pode ser
apontado para a infraestrutura deles e **o site atual sai do ar**. Vale
confirmar com eles o que exatamente está na fila antes que executem.

A segunda: aquele código, incluído como contato administrativo do domínio,
dá capacidade de gerir o domínio, DNS incluído — e foi concedido por um
serviço que nunca foi entregue. Vale conferir no painel do Registro.br
quem consta hoje como contato administrativo.

**Se não houver resposta**, a segunda cobrança deve ir para o comercial ou a
gerência da unidade, não para o `contato` genérico; levar os prints das
quatro conversas, com nome e foto da atendente cortados; e aí sim oferecer
as três alternativas menores — uma página de agendamento padrão da
plataforma vinculada ao cadastro, um endpoint somente-leitura de horários
livres, ou um feed iCal da agenda. Qualquer uma delas permitiria mostrar
disponibilidade real no site.

### Entregue em 7 de dezembro — com um defeito

A Clinovi respondeu e mandou o código de `iframe` da agenda online. A agenda
funciona quando aberta direto, mas **não pode aparecer dentro de outro site**
(cabeçalhos na seção 9). O site passou a abrir a agenda em outra aba no
mesmo dia, e uma mensagem foi enviada pedindo:

1. liberar o domínio `caiowandenkolk.com.br` para o `iframe`
   (`frame-ancestors https://caiowandenkolk.com.br`);
2. mudar as cores (fundo claro), mostrar as datas como dia/mês/ano e deixar
   a unidade já escolhida;
3. autorização para o site ter uma tela de agendamento própria, usando os
   mesmos endereços que a agenda deles usa, com aviso prévio se mudarem;
4. confirmar se o retorno também custa R$ 800,00, como a agenda mostra.

**Os endereços que a agenda usa**, caso a autorização do item 3 venha. Base
`https://sites.clinovi.com.br/_api/embed`, sempre com `s=caiowandenkolk.com.br`
e `unidade=1`: `act=tipo` (tipos de consulta), `act=formas&tipo=…` (só
"Particular"), `act=datas&tipo=…` (datas — inclui véspera de feriado, que
`act=horarios` depois recusa), `act=horarios&tipo=…&forma=…&data=AAAA-MM-DD`
(horários com `status` "Livre"). O agendamento é um POST com `act=agendar` e
nome, e-mail, celular e data de nascimento obrigatórios. Não enviam
cabeçalhos CORS: o navegador do paciente não consegue chamá-los a partir do
site, então uma versão própria teria de passar por um Apps Script
intermediário. Não usar sem a autorização por escrito.

**Desfecho.** Em 7 de dezembro a Clinovi autorizou por escrito a tela
própria (item 3), comprometendo-se a avisar antes de mudar os endereços, e
recusou liberar o `iframe` (item 1). A tela própria ligada à Clinovi
funcionou, mas era lenta demais e o tipo Seguimento não aparecia; em 8 de
dezembro o agendamento passou para o Google Agenda do consultório (seção 9).

---

## 11. Pendências em aberto

O agendamento é feito no próprio site, com o Google Agenda do consultório,
**desde 8 de dezembro de 2026** (seção 9).

- [x] Lançar na agenda "Consultório — Agendamentos" as consultas já marcadas na Clinovi, antes de divulgar — resolvido em 08/12 (seção 9)
- [x] A equipe passa a marcar as consultas por telefone nessa mesma agenda — resolvido em 08/12 (seção 9)
- [x] Apagar o projeto antigo do Apps Script ligado à Clinovi, com o acionador de 5 minutos — feito em 08/12 (seção 9)
- [x] Apagar o projeto de teste "Agenda consultório" no script.google.com — feito em 08/12 (seção 9)
- [x] Confirmar a verificação em duas etapas da conta Google do consultório — resolvido em 08/12 (seção 9)
- [x] Colar o `agenda-google.gs` novo em script.google.com, salvar e rodar `instalar` uma vez, para criar o acionador mensal dos feriados — feito em 08/12 (seção 9)
- [x] Confirmar a resposta do suporte do GitHub ao pedido de limpeza de 08/12 e testar se os commits antigos ainda abrem — resolvido em 08/12 (seção 12)
- [x] Conferir no Registro.br quem consta como contato administrativo do domínio — resolvido em 08/12 (seção 10)
- [x] Alinhar com a Clinovi sobre o Perfil da Empresa no mesmo endereço — resolvido em 08/12 (seção 5)
- [x] Criar e verificar o Perfil da Empresa no Google — resolvido em 08/12 (seção 5)
- [x] Conferir a resposta do Dr. Consulta ao pedido de exclusão de 07/12; reenviar se não houver até 21/12 — resolvido em 08/12 (seção 5)
- [x] Conferir os dados do perfil da Rede D'Or (Hospital Bartira?) antes de declará-lo no `sameAs` — resolvido em 08/12 (seção 5)
- [x] Colocar o site no campo "Home page" do Lattes — resolvido em 08/12 (seção 5)
- [x] Tirar o `www` do link da bio do Instagram — resolvido em 08/12 (seção 6)
- [x] Confirmar com o CRM-SP antes de qualquer rotina de pedir avaliações — resolvido em 08/12 (seção 7)

### Ideias avaliadas e não aplicadas

Ficam registradas para não serem rediscutidas do zero:

- **Fixar o eixo óptico da Source Serif** — levaria a fonte de 78 KB para
  32 KB, mas os títulos grandes passariam a ser desenhados com a óptica de
  texto pequeno. Medido, visível, não aplicado.
- **Escolhedor de horário em duas colunas** — datas à esquerda, horas à
  direita. Montado em prévia: ficou 31 px mais alto que o empilhado, deixava
  a dependência entre as duas escolhas ambígua e sobrava espaço na coluna
  das horas. Não aplicado.
- **Menu numerado no WhatsApp** (1 primeira consulta, 2 retorno...) — faz
  sentido para triagem de volume com secretária. Com o médico respondendo
  pessoalmente, acrescenta passos: seis mensagens contra quatro, e desencontra
  de quem já diz o que quer na primeira mensagem. Adiado.
- **Verificação de integridade no workflow** — dois testes estáticos antes do
  deploy: toda classe usada no HTML tem regra no CSS, e todo `href`/`src` local
  aponta para arquivo existente. Teria pegado a regressão do rodapé no commit
  que a causou. Proposto e adiado.
- **Carregar o mapa do Google só ao clicar** — hoje o `iframe` contata o Google
  em toda visita, o que é incoerente com ter hospedado as fontes localmente por
  privacidade. Não aplicado.
- **Fotos da clínica** vindas de `clinovi.com.br` para a seção de localização.
  Dependem de autorização da Clinovi e dos arquivos originais.

---

## 12. Repositórios e dados de pacientes

**Nunca colocar dados de pacientes em nenhum repositório**, nem nos privados:
nome, RGHC, data de nascimento, diagnóstico, planilhas, backups do
localStorage ou mensagens de commit que citem alguém. Os dados ficam no
navegador (as ferramentas) ou nos sistemas do hospital. Um repositório privado
pode virar público, ser copiado ou ser lido por quem tiver acesso à conta.

### Os repositórios (todos da conta `caioplaystation1994-dev`)

| Repositório | Visibilidade | Conteúdo |
|---|---|---|
| `site-consultorio` | público | Este site (`docs/`), o script da agenda e esta memória |
| `ferramentas-clinicas` | privado | Documentos, laudo e portal publicados em `/app/` (seção 8) |
| `pesquisa-adesao` | privado | Coleta de dados da pesquisa de adesão, não publicada |
| `arquivo-projetos` | privado | Os 25 ramos antigos, guardados sem dados de pacientes |

A separação foi feita em 8 de dezembro de 2026, levando junto o histórico de
cada arquivo. A carteira de investimentos foi apagada no mesmo dia, a pedido,
e não foi para nenhum repositório.

Aqui ficam só dois ramos: `main`, que publica, e o ramo de trabalho do Claude.
Ramos de trabalho novos devem ser apagados depois de mesclados.

### Dados de pacientes expostos (junho a dezembro de 2026)

Ao separar os repositórios, em 8 de dezembro de 2026, apareceram em ramos
antigos deste repositório, que é **público**, arquivos de backup com dados de
pacientes da pesquisa, enviados a partir de junho de 2026, e um commit cuja
mensagem citava um paciente. A `main` nunca os teve, e o repositório não tem
cópias (forks). O que foi feito em 08/12:

1. Os 25 ramos antigos foram copiados para `arquivo-projetos` com esses
   arquivos removidos de todo o histórico e os nomes nas mensagens trocados
   por "[paciente]".
2. Os 24 ramos foram apagados daqui (sobraram `main` e o ramo de trabalho).
3. Foi pedido ao suporte do GitHub que apague a cópia oculta dos commits.
   Sem isso eles continuam abrindo para quem souber o código. A lista de
   arquivos e commits está no chamado, e não aqui, de propósito: este
   repositório é público.
4. O responsável pelos dados foi avisado.
