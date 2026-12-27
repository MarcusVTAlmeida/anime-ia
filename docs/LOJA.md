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

- **Nome:** AnimeIA — Histórias de One Piece com IA
- **Pacote:** `com.animeia`
- **Versão:** 1.0.0 (versionCode 1)
- **Categoria:** Jogos → RPG / Aventura
- **Classificação indicativa sugerida:** 12+ / Teen (violência fantasia leve)

## Textos da ficha (PT-BR)

### Descrição curta (até 80 caracteres)
> Crie seu pirata, ganhe fruta, Haki ou arma e mude o mar com IA.

### Descrição completa
> **O mar escreve a história. Você decide o rumo.**
>
> AnimeIA é um RPG narrativo por texto ambientado no mundo de One Piece. Você
> cria um protagonista original e joga turno a turno: cada escolha muda o
> mundo, os personagens e o seu destino.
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
> AI-driven One Piece RPG: roll a pirate, gain a Fruit, Haki or weapon.

### Full description
> **The sea writes the story. You choose the course.**
>
> AnimeIA is a text RPG set in the world of One Piece. Create an original
> protagonist and play turn by turn: every choice changes the world, the
> characters and your fate.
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

Responda no Play Console:

- **E-mail:** coletado (login), para autenticação. Não vendido.
- **Conteúdo do usuário:** histórias, nomes de personagem e inícios
  compartilhados. Inícios compartilhados são públicos na coleção
  `sharedStarts`.
- **Atividade no app:** telemetria local no dispositivo. Hoje **não é
  enviada** a servidores.
- **Denúncias:** motivo, início denunciado, data e UID (se autenticado),
  usados só para moderação.
- **Exclusão:** o jogador pode apagar personagens/mundos no app, remover um
  início compartilhado e solicitar exclusão da conta por e-mail.
- **Criptografia em trânsito:** sim (HTTPS para Firebase e Cloudflare Worker).
- **Crianças:** público-alvo 12+; não direcionado a menores de 13.

## Conteúdo gerado por usuário (UGC)

O app publica **inícios compartilhados** (texto e nome do autor) no Firestore.
A moderação já está preparada:
- botão **“Denunciar conteúdo”** em cada início, com motivo;
- o início denunciado fica oculto para quem denunciou;
- a denúncia é registrada na coleção `denunciasInicios` (apenas contas
  autenticadas podem gravar; o app não lê nem edita);
- cada denúncia incrementa `denuncias` no documento; **ao atingir 5, o início
  é removido automaticamente** (regra do Firestore permite o delete);
- revisão manual no console do Firebase para os casos restantes.

Ainda falta definir uma política de resposta (prazo, remoção e possível
bloqueio do autor) e um canal público de contato.

## Ranking do desafio semanal

- Coleção `rankingDesafios/{semana}/jogadores/{uid}`: leitura pública, cada
  conta grava apenas o próprio documento (regra no Firestore).
- Pontuação enviada a cada turno: turnos, recompensa, nível, vida e nome.
- Convidados jogam o desafio, mas precisam entrar na conta para pontuar.


## Checklist rápido de publicação
Ver `docs/CHECKLIST_LOJA.md` para o passo a passo técnico (build, keystore,
Play Console e testes fechados).
