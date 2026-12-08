# Dados-Reumato-Claude

Aplicativos independentes, cada um em **um único arquivo HTML**, que rodam direto no navegador sem
instalação, sem servidor e sem build. Os dados ficam apenas no navegador de quem usa
(`localStorage`); nada é enviado para servidores.

O site do consultório (`docs/`) tem a sua própria memória em `SITE.md`.

| Arquivo | O que é |
|---|---|
| `index.html` | Portal das ferramentas clínicas |
| `documentos_ambulatorio.html` | Relatório, receita e solicitação de exames |
| `laudo_imunobiologicos.html` | Laudos de autorização de imunobiológicos (DUT 65/ANS) |
| `coleta_dados_reumatologia.html` | Formulário de coleta de dados de pesquisa em reumatologia (adesão ao tratamento) |

As ferramentas clínicas são publicadas no site pelo workflow `.github/workflows/pages.yml`, que
copia os arquivos da `main` para `docs/app/` injetando `noindex` e a tela de senha.
