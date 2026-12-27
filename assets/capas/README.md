# Capas e ícones dos universos

Artes locais usadas nos cards da Home, no topo do Universo, no fundo padrão do
desafio, nas miniaturas de aventura, no cartão de momento e no selo do desafio.

## Arquivos por universo

| Universo | Capa (16:10, 1080×675) | Ícone (1:1, 512×512) |
| --- | --- | --- |
| One Piece | `onepiece.jpg` | `onepiece-icone.jpg` |
| Jujutsu Kaisen | `jujutsu.jpg` | `jujutsu-icone.jpg` |
| Naruto | `naruto.jpg` | `naruto-icone.jpg` |
| Dragon Ball | `dragonball.jpg` | `dragonball-icone.jpg` |
| Hunter x Hunter | `hunterxhunter.jpg` | `hunterxhunter-icone.jpg` |

O registro central fica em `src/universes/capas.js` (`capaDoUniverso` e
`iconeDoUniverso`); `listarUniversos()` e `getUniverso()` expõem `capa` e `icone`.

## Origem e direitos

São imagens promocionais oficiais dos animes obtidas do catálogo AniList
(banners e pôsteres hospedados no CDN da AniList), recortadas e comprimidas para
caber no APK. Os direitos são dos respectivos detentores; o app é um projeto de
fã sem vínculo oficial (veja a tela Sobre). Para publicação comercial ou lojas,
substitua por artes licenciadas mantendo os mesmos nomes de arquivo.

## Capas específicas (opcional)

O registro por universo em `src/universes/<id>/capas.js` continua valendo para
artes específicas de um desafio semanal (`CAPAS_DESAFIO`), de uma aventura
(`CAPAS_AVENTURA`) ou de um personagem (`CAPAS_PERSONAGEM`). Sem entrada
específica, o app usa a capa/ícone do universo.

- Desafio semanal: 16:9 ou 4:3, 1080×608 ou 1080×810, sem texto na arte.
- Aventura/personagem: 1:1 ou 4:5, até ~1 MB.
