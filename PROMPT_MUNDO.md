CONTEXTO
App "anime-ia" (React Native puro, SEM Expo, JavaScript). Já existem: navegação, telas, engine (state, rules, combat), gameStorage, ai (aiClient, promptBuilder, memory, config), GameContext e universes/onepiece. Sem Firebase e sem backend por enquanto.

REGRA PRINCIPAL
Altere o mínimo necessário nos arquivos existentes. Não refatore, não renomeie, não mude o que já funciona. Prefira criar arquivos novos e fazer pequenas inserções nos antigos. Não instale dependências no app. Se algo falhar, corrija só o trecho com erro. Nunca coloque chaves de API no código.

OBJETIVO
A IA conduz a aventura SEMPRE dentro do cânone de One Piece. O mundo tem memória persistente: NPCs lembram do que o jogador fez, e as regras se mantêm (Ace vivo = Mera Mera indisponível; fruta comida fica com o jogador). A IA propõe, o código decide.

ETAPA 1 - IMPORTADOR DA ENCICLOPÉDIA (script, fora do app)
Crie scripts/importWiki.js (Node, usando fetch nativo) que consulta a MediaWiki API https://onepiece.fandom.com/api.php, lê a infobox de cada página listada em scripts/lista.json (personagens, ilhas, frutas) e gera os JSONs de knowledge. Requisitos:
- Extrair só campos usados pelo jogo (nome, epíteto, tripulação, fruta, haki, recompensa, status, personalidade curta, aliados, inimigos, local).
- Cada registro: fonte (URL), verificadoEm (data), statusCanonico ("confirmado" ou "incerto").
- Campo ausente ou duvidoso: "verificar": true. Nunca inventar.
- Reescrever em textos curtos; não copiar parágrafos (licença CC-BY-SA); manter crédito da fonte.
- Pausa entre requisições e tratamento de erro por página.
- scripts/lista.json começa com poucos itens (ex.: Luffy, Zoro, Ace, Mera Mera no Mi, Loguetown) e é fácil de expandir.
Se um arquivo manual existir em fontes/, usá-lo para complementar.

ETAPA 2 - BASE DE CONHECIMENTO (enciclopédia, dados estáveis)
Em src/universes/onepiece/knowledge/: characters.json, islands.json, fruits.json, haki.json, timeline.json e index.js com getNPC(id), getIsland(id), getFruta(id), getNPCsNoLocal(localId, mundo). Incluir "versaoBase" (ex.: "1.0.0") em index.js. timeline.json define pontos de partida e, para cada um, quem está vivo, onde está e quem possui cada fruta.

ETAPA 3 - ESTADO DA CAMPANHA
Crie knowledge/worldState.js com criarEstadoInicial(pontoDaTimeline), que GERA o estado a partir de timeline.json e fruits.json:
- versaoBase: versão da base usada ao iniciar (a campanha não muda silenciosamente quando a base for atualizada)
- frutas: { [id]: { disponivel, dono } }
- personagens: { [id]: { vivo, local, hostil, hostilMotivo, aliado, memorias: [] } }
- jogador: { fruta, haki: {observacao, armamento, rei}, recompensa, tripulacao: [], aliados: [], inimigos: [], localAtual }
- eventos: []

ETAPA 4 - PERSISTÊNCIA
Crie src/services/worldStorage.js com salvarMundo(universeId, personagemId, mundo) e carregarMundo(universeId, personagemId) via AsyncStorage, com chaves separadas por personagem. Em GameContext.js: carregar o mundo ao iniciar (se não existir, criarEstadoInicial), manter no estado e salvar a cada turno com a campanha. Apenas inserções necessárias.

ETAPA 5 - PROMPT
Reescreva src/universes/onepiece/prompt.js com regras fixas: apenas fatos canônicos; nunca inventar personagens, ilhas, frutas ou poderes; se faltar informação ou o registro for "incerto", não afirmar como fato (narrar de forma vaga ou evitar); NPCs agem conforme personalidade, poder e memórias; respeitar o estado do mundo; responder só em JSON.
Em promptBuilder.js inclua só o relevante ao turno: ilha atual, NPCs presentes (ficha, estado, memórias sobre o jogador), poderes do jogador e limites, regras de consistência derivadas do estado (mortos, frutas indisponíveis), resumo e turnos recentes (memory.js sem alterar).

ETAPA 6 - FORMATO E VALIDAÇÃO
Estenda o JSON da IA mantendo os campos atuais e adicionando "mundo":
{ "narrativa", "escolhas", "mudancas": {"vida","itens"},
  "mundo": { "localAtual", "npcs": [{ "id", "hostil"?, "aliado"?, "memoria"?, "vivo"? }],
             "frutaComida", "haki": {"observacao"?, "armamento"?, "rei"?},
             "recompensa", "evento" } }
Crie src/engine/worldRules.js com validarMundo(mundoAtual, mudancasMundo), ÚNICO ponto que altera o mundo:
- rejeitar ids inexistentes na base;
- rejeitar fruta indisponível ou se o jogador já tiver uma;
- rejeitar matar/ressuscitar personagem sem justificativa no evento;
- NPC só recebe memória se estiver presente na cena;
- limitar tamanho de memória/evento e variação de recompensa;
- haki evolui só em passos graduais.
Parte inválida é descartada; o resto do turno é mantido. Em violação grave do cânone, repetir a chamada uma vez informando a regra violada; se falhar de novo, mostrar narrativa segura sem alterar o mundo. Integrar após validarRespostaIA no GameContext, mantendo validarMudancas.

ETAPA 7 - CONSEQUÊNCIAS E MEMÓRIA
- Atos relevantes (atacar, ajudar, trair, recrutar) viram entrada em npc.memorias e mundo.eventos.
- Atacar NPC: hostil=true com hostilMotivo; os prompts seguintes instruem o NPC a agir assim, mesmo muito tempo depois.
- Limite de 20 memórias por NPC; as mais antigas são resumidas em uma linha.

ETAPA 8 - TESTE
Altere simulado() em aiClient.js para devolver o campo "mundo" e crie um teste simples (node) de validarMundo cobrindo: fruta indisponível rejeitada, id inexistente rejeitado, memória em NPC ausente rejeitada, ataque gerando hostil=true.

ENTREGA
Liste arquivos criados e alterados (o que mudou em cada existente), como rodar o importador e testar, e quais dados ficaram "verificar".