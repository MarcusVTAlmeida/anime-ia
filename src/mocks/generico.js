/**
 * Pacote neutro usado por qualquer universo que ainda não tenha mocks próprios.
 * Mantém o app funcional ao adicionar um novo anime.
 */
export const mockGenerico = {
  narracoes: {
    combate: [
      'O confronto explode em movimento. Você {acao} e sente o impacto subir pelos braços. {npc} responde com uma técnica rápida, e o eco do golpe se espalha pelo cenário. O ar fica pesado. Nenhum dos dois parece disposto a recuar primeiro.',
      'Você escolhe a violência e o mundo responde à altura. {npc} não hesita; o contra-ataque vem antes de seus pés encontrarem equilíbrio. Quando a poeira baixa, há um novo espaço vazio entre vocês — e uma tensão que não existia antes.',
      'Seu movimento encontra resistência imediata. {npc} absorve parte do impacto e devolve um golpe curto. A luta ainda está em aberto, mas cada segundo pesa. Ao redor, o cenário parece prender a respiração.',
    ],
    social: [
      'Você fala e {npc} ouve com atenção calculada. A resposta demora o suficiente para ser desconfortável. Quando vem, cada frase parece escolhida para esconder outra. Há algo aqui que exige cuidado.',
      'A conversa ganha um ritmo próprio. {npc} cruza os braços enquanto você {acao}, e uma expressão difícil de ler passa pelo seu rosto. No fim, ele oferece uma informação parcial e observa sua reação.',
      'Suas palavras mudam o clima do lugar. {npc} aproxima-se, baixa a voz e responde com uma pergunta em vez de uma confirmação. O que parecia simples agora tem mais de uma camada.',
    ],
    investigacao: [
      'Você examina os detalhes e encontra uma pista pequena demais para ser acidente: uma marca recente, fora de lugar. Quando você {acao}, o padrão começa a fazer sentido. {npc} observa seu trabalho sem oferecer ajuda.',
      'A pista aparece depois de uma segunda olhada. Você {acao} e nota uma inconsistência no cenário. Alguém esteve aqui antes e tentou esconder algo às pressas.',
      'O ambiente guarda mais informação do que parece. Você {acao} e percebe um detalhe que não combina com o restante. Do outro lado do cenário, passos se afastam.',
    ],
    fuga: [
      'Você se move antes que o cerco se feche. O caminho é estreito e incerto, mas cada passo abre distância. Atrás de você, vozes se sobrepõem. Você {acao} e o mundo vira uma sequência de esquinas, sombras e respiração curta.',
      'A fuga é rápida e desajeitada. Você {acao}, derruba alguma coisa no caminho e não olha para trás. Quando finalmente para, não sabe se está sozinho ou apenas escondido.',
    ],
    padrao: [
      'O cenário ao redor se move em um ritmo silencioso. Você {acao}, e o mundo responde com pequenos indícios: uma porta entreaberta, uma sombra que muda de lugar, um som que não combina. {npc} observa de longe.',
      'Um instante de calma se abre diante de você. Você {acao}. A reação não é imediata, mas o ambiente muda de tom, como se uma decisão já tivesse sido tomada em algum lugar fora de vista.',
      'Você escolhe seu próximo movimento. {npc} não interfere, mas acompanha cada gesto. A paisagem ao redor parece maior agora, e também mais cheia de possibilidades.',
    ],
  },
  escolhas: {
    combate: [
      'Manter a pressão.',
      'Recuar e observar o oponente.',
      'Tentar encerrar o confronto com palavras.',
    ],
    social: [
      'Fazer uma pergunta direta.',
      'Oferecer algo em troca.',
      'Desviar do assunto e observar.',
    ],
    investigacao: [
      'Seguir a pista imediatamente.',
      'Procurar alguém que possa confirmar.',
      'Registrar tudo e esperar.',
    ],
    fuga: [
      'Continuar sem olhar para trás.',
      'Parar e ouvir o que se aproxima.',
      'Mudar de direção na próxima esquina.',
    ],
    padrao: [
      'Avançar com cuidado.',
      'Observar antes de agir.',
      'Chamar a atenção de alguém.',
    ],
  },
  itens: [
    'Fragmento de metal',
    'Bilhete dobrado',
    'Frasco pequeno',
    'Chave sem identificação',
  ],
  detalhes: [
    'uma luz se acende ao longe',
    'o vento muda de direção',
    'um som se repete três vezes',
    'uma sombra cruza o caminho',
  ],
};
