# Publicação na loja — AnimeIA

Guia de listing, classificação e materiais para publicar o AnimeIA na Google
Play (e, depois, na App Store).

> **Atenção jurídica (IP):** One Piece é propriedade intelectual de terceiros.
> Um app de fã pode ser removido da loja e ter a monetização bloqueada. Para
> publicar comercialmente, escolha um destes caminhos:
> 1. manter o app gratuito e sem anúncios, com aviso de projeto de fã;
> 2. obter licença;
> 3. publicar universos originais (o código já é genérico por `src/universes/`).
>
> A Play Store exige que você declare que tem direito de usar o conteúdo.

## Nome e identidade

- **Nome:** AnimeIA: RPG de Anime (23 caracteres; a Play aceita até 30)
- **Pacote:** `com.animeia`
- **Versão:** 1.0.0 (versionCode 1)
- **Categoria:** Jogos → RPG / Aventura
- **Classificação indicativa sugerida:** 12+ / Teen (violência fantasia leve)

## Textos da ficha (PT-BR)

### Descrição curta (até 80 caracteres)
> RPG narrativo de anime: escolha, lute e mude o mundo a cada turno.

### Descrição completa
> **O mar escreve a história. Você decide o rumo.**
>
> AnimeIA é um RPG narrativo por texto com cinco universos: One Piece,
> Jujutsu Kaisen, Naruto, Dragon Ball e Hunter x Hunter. Você cria um
> protagonista original e joga turno a turno: cada escolha muda o mundo, os
> personagens e o seu destino.
>
> **Crie seu navegante**
> Escolha nome, estilo de luta e distribua atributos. No nascimento, você pode
> receber uma Akuma no Mi, Haki, uma arma — ou nenhum poder e conquistar tudo
> durante a jornada. Frutas são únicas: só quem comeu pode usar.
>
> **Um mundo que lembra**
> Ilhas, NPCs, frutas, recompensas e consequências ficam salvos. Personagens
> lembram do que você fez, e o mundo continua mesmo quando você fecha o app.
>
> **Poderes que evoluem**
> Treine Haki, descubra novos usos da sua fruta e transforme armas comuns em
> armas de nome. O progresso é gradual e conquistado na história.
>
> **Sua aventura, do seu jeito**
> Jogue no modo história ou crie um objetivo personalizado. Acompanhe o diário
> em capítulos, complete missões e compare sua jornada no desafio semanal.
>
> **Compartilhe momentos**
> Transforme cenas marcantes em cards de texto e mostre sua fruta, Haki, armas
> e recompensa para os amigos.
>
> *Projeto de fã, sem vínculo oficial com os detentores de One Piece.*

## Textos da ficha (EN)

### Short description (80 chars)
> AI anime RPG: choose, fight and change the world every turn.

### Full description
> **The sea writes the story. You choose the course.**
>
> AnimeIA is a text RPG with five universes: One Piece, Jujutsu Kaisen,
> Naruto, Dragon Ball and Hunter x Hunter. Create an original protagonist and
> play turn by turn: every choice changes the world, the characters and your
> fate.
>
> - Create your navigator: name, fighting style and attributes.
> - Start with a Devil Fruit, Haki, a weapon — or none at all and earn them.
> - Fruits are unique: only the eater can use them.
> - A persistent world with islands, NPCs, bounties and consequences.
> - Powers evolve through training and story choices.
> - Story mode or a custom objective, chapter journal and weekly challenge.
> - Share your best moments as text cards.
>
> *Fan project, not affiliated with the One Piece rights holders.*

## Palavras-chave
One Piece, RPG, IA, narrativa, aventura, pirata, fruta do diabo, Haki, RPG por
texto, história interativa, anime, fantasia.

## Materiais necessários

| Material | Especificação | Onde usar |
|---|---|---|
| Ícone | PNG 512×512, sem transparência | Play Console |
| Ícone adaptativo | 1024×1024 + camadas | Build Android |
| Feature graphic | PNG/JPG 1024×500 | Play Console |
| Screenshots | 6 a 8, mínimo 1080×1920 | Ficha da loja |
| Splash | 1242×2436 (opcional) | App |

### Roteiro de screenshots
1. Criação com estilo, atributos e **poderes de nascimento**.
2. Cena da história com o HUD (vida, fruta, itens).
3. Ficha com **Haki, fruta, armas e recompensa**.
4. Diário em **capítulos**.
5. **Desafio da semana** com seed fixa.
6. Compartilhamento de um momento.

## Segurança de dados (Data safety)

Responda no Play Console de acordo com o comportamento real (Firebase + AdMob):

- **E-mail:** coletado (login), para autenticação e gerenciamento da conta. Não vendido.
- **Nome e foto de perfil:** nome de exibição e foto opcional (miniatura em
  base64 no Firestore) aparecem no ranking público e nos inícios compartilhados.
- **Conteúdo do usuário:** histórias, nomes de personagem e inícios
  compartilhados (estes são públicos em `sharedStarts`).
- **IDs de dispositivo/publicidade (Google AdMob):** o SDK do AdMob pode
  coletar ID de publicidade, dados do dispositivo e IP para exibir e medir
  anúncios; declarar coleta/compartilhamento para publicidade conforme o
  guia de Data Safety do AdMob para o SDK usado. O app pede consentimento (UMP)
  antes de inicializar o SDK quando exigido.
- **Atividade no app:** telemetria local no dispositivo; hoje **não é
  enviada** a servidores (os contadores podem ser espelhados no usuário).
- **Denúncias:** motivo, início ou cena denunciada, data e UID (se autenticado),
  usados só para moderação.
- **Exclusão:** o jogador exclui a conta em Ajustes > Conta (senha atual),
  apaga personagens/mundos no app e remove inícios compartilhados. A Play
  também exige uma URL pública de exclusão de conta.
- **Criptografia em trânsito:** sim (HTTPS para Firebase, AdMob e Cloudflare
  Worker).
- **Crianças:** público-alvo 12+; não direcionado a menores de 13.

## Conteúdo gerado por usuário (UGC) e IA

O app publica **inícios compartilhados** (texto e nome do autor) no Firestore e
gera narração por IA. Medidas de moderação implementadas:

- antes de publicar, o jogador precisa aceitar os termos de publicação
  (proíbe conteúdo ofensivo, ilegal, sexual, de ódio, spam e dados pessoais);
- botão **"Denunciar conteúdo"** em cada início, com motivo; o início
  denunciado fica oculto para quem denunciou;
- botão **"Bloquear autor"** em cada início, ocultando os demais inícios do
  mesmo autor neste aparelho;
- a denúncia é registrada em `denunciasInicios` (somente contas autenticadas;
  o app não lê nem edita); ao atingir 5 denúncias o início é removido;
- a narração gerada por IA tem **"Denunciar cena"** no menu de opções da
  história; a denúncia fica local e, com conta, também em `denunciasConteudo`
  para revisão no console do Firebase.

Pendências manuais: publicar termos de uso públicos com prazo/canal de
resposta, revisar periodicamente `denunciasInicios`/`denunciasConteudo` e agir
sobre contas reincidentes.

## Ranking do desafio semanal

- Coleção `rankingDesafios/{semana}/jogadores/{uid}`: leitura pública, cada
  conta grava apenas o próprio documento (regra no Firestore).
- Pontos são da **conta**: turnos do Desafio semanal acumulam por usuário,
  independente do personagem/história; nome e foto vêm do perfil.
- A lista mostra foto, nome e pontos (breve relatório do usuário; o cartão de
  chama/bônus continua no topo).

## Anúncios (AdMob)

- Builds normais usam os IDs oficiais de teste do Google; o build de loja usa
  `admob.local.json` (fora do Git) via `node scripts/buildPlayStore.js`.
- Banner fixo 320×50 acima das abas e intersticial premiado opcional na tela de
  morte (revive com metade da vida; a luta continua). O jogador sempre pode
  aceitar o fim sem assistir ao anúncio.
- Ativar a mensagem de privacidade (UMP) no console do AdMob e declarar
  anúncios na Play Console.

## Checklist rápido de publicação
Ver `docs/CHECKLIST_LOJA.md` para o passo a passo técnico (build, keystore,
Play Console e testes fechados).
