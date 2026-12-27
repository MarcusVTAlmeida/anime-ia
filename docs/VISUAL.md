# Direção visual do AnimeIA

## Conceito
**Diário de bordo encontrado num navio**: papel pergaminho, tinta azul-marinho,
maré em teal, coral para ação e dourado para valor/recompensa. A sensação deve
ser de caderno de aventura premium, não de painel de administração.

## Paleta

| Token | Hex | Uso |
|---|---|---|
| `primaria` | `#0B3C56` | cabeçalhos, botões principais, links |
| `secundaria` | `#1D8FA8` | ondas, detalhes, ícones |
| `destaque` | `#D24A3B` | ação principal (criar/entrar/compartilhar) |
| `dourado` | `#C9A227` | recompensa, selo da semana, detalhes premium |
| `fundo` | `#F6F1E6` | pergaminho |
| `superficie` | `#FFFDF8` | cartões |
| `texto` | `#14242D` | títulos e corpo |
| `textoSecundario` | `#5C6D75` | apoio |
| `borda` | `#E6DDCD` | divisórias e contorno |
| `vida` | `#C8453C` | perigo, vida baixa |
| `sucesso` | `#2F8A62` | vida saudável |
| `aviso` | `#C0841F` | energia média |

Regra: **um** destaque coral por tela. Dourado é tempero, não cor de botão.

## Tipografia
- Título de tela: 30, peso 900, `letterSpacing -0.4`
- Título de seção: 18, peso 900
- Corpo: 15, `lineHeight 22`
- Apoio: 12, `lineHeight 19`
- Rótulo: 11, caixa alta, `letterSpacing 1`
- Botão: 17, peso 800
- Evite blocos com mais de 4 linhas sem respiro.

## Componentes
- **Cartão**: raio 20, borda 1, sombra suave (offset 0/8, opacidade 0.08)
- **Botão**: pílula, altura mínima 48, sombra nos sólidos, escala 0.98 ao tocar
- **Etiqueta**: pílula, caixa alta, fundo translúcido
- **Barra de vida**: trilho com borda e brilho no preenchimento
- **Abas**: pílula ativa atrás do ícone, barra elevada
- **Capas**: 16:9 para desafio; 1:1/4:5 para personagem; sem texto na arte

## Telas

### Login
Marca grande, frase curta e um cartão de conta. O caminho mais importante é
**Jogar sem conta**; login é secundário.

### Home
Título forte, “Conta” como pill, cartão do universo com capa, versão e aviso de
projeto de fã no rodapé.

### Universo
1. Hero do universo
2. **Desafio da semana** com capa + selo dourado
3. Lembrete de aventura parada
4. Lista de aventuras com miniatura de capa, vida e “Continuar”

### Criação
Nome → modo → estilo → atributos → **Poderes de nascimento**. O sorteio deve
parecer abrir um pacote: fruta, Haki e arma em destaque.

### História
HUD compacto (vida, fruta, itens), narrativa curta, botão de compartilhar e no
máximo 3 escolhas. O texto é o protagonista visual.

### Ficha
Capa como fundo do cabeçalho, vida, **Poderes** (fruta/Haki/armas/recompensa),
atributos e inventário.

### Histórico
Abertura, **Capítulos** (índice), jornada completa, eventos e memórias.

## Imagens
- Arte original, sem personagens/logos de One Piece (risco de IP).
- Sem texto na imagem; o app desenha selo, título e local.
- Desafio: 1080×608 ou 1080×810.
- Personagem: 1024×1024 ou 1024×1280.
- Peso ideal < 500 KB; JPG salvo com qualidade ~80.

## O que evitar
- Muitas cores fortes competindo
- Emoji em todos os títulos
- Cartões com raios diferentes na mesma tela
- Parágrafos longos no corpo
- Texto sobre imagem sem scrim
- Sombras duras/escuras no Android

## Próximos passos visuais
1. Capas reais registradas em `src/universes/onepiece/capas.js`
2. Fonte customizada (exige asset nativo e rebuild)
3. Ícones de aba em SVG (exige biblioteca nativa; hoje são emojis)
4. Microanimações com `Animated` nativo (fade da narrativa, pulso de vida baixa)
5. Skeleton de carregamento no lugar de spinners
6. Onboarding de 3 telas
