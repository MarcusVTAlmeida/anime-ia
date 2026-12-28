/* global globalThis */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { frasesDosUniversos } from '../universes/frasesDosUniversos';

const CHAVE = '@anime-ia/idioma';

export const IDIOMAS = [
  { id: 'pt', nome: 'Português' },
  { id: 'en', nome: 'English' },
  { id: 'es', nome: 'Español' },
];

const TEXTOS = {
  pt: {
    'tabs.historia': 'História',
    'tabs.historico': 'Histórico',
    'tabs.inicios': 'Inícios',
    'tabs.config': 'Ajustes',
    'tabs.ficha': 'Ficha',
    'tabs.missoes': 'Missões',
    'tabs.relacoes': 'Relações',
    'tabs.exit': 'Sair',
    'tabs.exitHint': 'Sair da campanha',
    'tabs.inicio': 'Início',
    'tabs.ranking': 'Ranking',
    'nav.back': 'Voltar',
    'nav.universe': 'Universo',
    'relacoes.title': 'Relações e grupo',
    'relacoes.subtitle':
      'Quem caminha com você, quem lembra de você e quem quer o seu fim.',
    'relacoes.crew': 'Seu grupo',
    'relacoes.crewEmpty': 'Você ainda não tem um grupo fixo.',
    'relacoes.island': 'Ilha atual',
    'relacoes.bounty': 'Recompensa',
    'relacoes.allies': 'Aliados',
    'relacoes.enemies': 'Inimigos',
    'relacoes.npcs': 'Personagens que lembram de você',
    'relacoes.empty': 'Ninguém marcante cruzou seu caminho ainda.',
    'relacoes.ally': 'Aliado',
    'relacoes.hostile': 'Hostil',
    'relacoes.neutral': 'Neutro',
    'relacoes.recruit': 'Recrutar',
    'relacoes.makeAlly': 'Aliado',
    'relacoes.makeEnemy': 'Inimigo',
    'relacoes.neutralize': 'Neutro',
    'relacoes.relationSaved': 'Relação atualizada.',
    'relacoes.relationError': 'Não foi possível salvar a relação agora.',
    'historia.options': 'Opções',
    'historia.optionsHint':
      'Status, ficha, missões, inventário, compartilhamento e narrador.',
    'config.title': 'Configurações',
    'config.subtitle':
      'Ajuste o idioma, o narrador e a sua conta. As preferências ficam salvas neste dispositivo.',
    'config.quickNav': 'Ir para',
    'config.quickAppearance': 'Aparência',
    'config.quickGame': 'Jogo',
    'config.quickAudio': 'Som',
    'config.quickLanguage': 'Idioma',
    'config.quickNarrator': 'Voz',
    'config.quickNotifications': 'Avisos',
    'config.quickAccount': 'Conta',
    'config.quickHelp': 'Ajuda',
    'config.language': 'Idioma do app',
    'config.languageHint':
      'O padrão segue o idioma do aparelho. Você pode trocar quando quiser.',
    'config.narrator': 'Narrador de voz',
    'config.narratorHint':
      'Quando ligado, o narrador lê a cena em voz alta durante a história.',
    'config.narratorBeta':
      'Nenhum motor de voz do Android foi encontrado. Instale ou ative o Google Text-to-Speech nas configurações do aparelho para ouvir a narração.',
    'config.sysNotifications': 'Notificações do sistema',
    'config.sysNotificationsHint':
      'Lembretes diários fora do app (20h) para continuar sua aventura.',
    'config.sysNotificationsBeta':
      'Este APK não inclui o módulo de notificações do sistema. O sino interno continua funcionando.',
    'config.sysNotificationsBlocked':
      'Permissão de notificações não concedida. Ative nas configurações do Android.',
    'config.appearance': 'Aparência',
    'config.appearanceHint':
      'O modo de exibição recarrega a interface para aplicar o tema; sua aventura continua salva.',
    'config.mode': 'Modo de exibição',
    'config.modeClaro': 'Claro',
    'config.modeEscuro': 'Escuro',
    'config.modeLeitura': 'Leitura',
    'config.fontSize': 'Tamanho da fonte',
    'config.fontSmall': 'Pequena',
    'config.fontNormal': 'Normal',
    'config.fontLarge': 'Grande',
    'config.fontXLarge': 'Muito grande',
    'config.narratorOn': 'Ligado',
    'config.narratorOff': 'Desligado',
    'config.voice': 'Voz do narrador',
    'config.voiceHint':
      'Escolha uma voz instalada para o idioma do app ({idioma}). Cada idioma guarda a própria escolha.',
    'config.voiceAuto': 'Automática (padrão do sistema)',
    'config.voiceLoading': 'Carregando vozes do aparelho...',
    'config.voiceEmpty':
      'Nenhuma voz extra encontrada para este idioma. O sistema usa a voz padrão.',
    'config.voiceOffline': 'Offline',
    'config.voiceNetwork': 'Rede',
    'config.voiceTest': 'Ouvir exemplo',
    'config.speed': 'Velocidade da voz',
    'config.speedSlow': 'Lenta',
    'config.speedNormal': 'Normal',
    'config.speedFast': 'Rápida',
    'config.speedVeryFast': 'Muito rápida',
    'config.account': 'Conta',
    'config.signedAs': 'Você está conectado como',
    'config.guest': 'Você está jogando como convidado.',
    'config.signIn': 'Entrar ou criar conta',
    'config.deleteAccount': 'Excluir minha conta',
    'config.deleteTitle': 'Excluir conta?',
    'config.deleteText':
      'Isso apaga os dados sincronizados da conta (personagens, campanhas e inícios compartilhados). Os saves locais deste aparelho continuam.',
    'config.deleteConfirm': 'Excluir',
    'config.cancel': 'Cancelar',
    'config.deleteSuccess': 'Conta excluída.',
    'conta.title': 'Minha conta',
    'conta.manage': 'Gerenciar conta',
    'conta.guestTitle': 'Você está jogando como convidado',
    'conta.guestText': 'Entre ou crie uma conta para aparecer no ranking com seu nome e foto.',
    'conta.signIn': 'Entrar ou criar conta',
    'conta.profile': 'Perfil público',
    'conta.changePhoto': 'Alterar foto',
    'conta.removePhoto': 'Remover foto',
    'conta.photoSaved': 'Foto atualizada.',
    'conta.photoError': 'Não foi possível usar essa imagem. Tente outra.',
    'conta.photoBig': 'A imagem ficou grande demais. Escolha outra foto.',
    'conta.name': 'Nome de exibição',
    'conta.namePlaceholder': 'Como você quer aparecer no ranking',
    'conta.saveName': 'Salvar nome',
    'conta.nameSaved': 'Nome atualizado.',
    'conta.nameInvalid': 'O nome precisa ter entre 2 e 30 caracteres.',
    'conta.email': 'E-mail',
    'conta.changeEmail': 'Alterar e-mail',
    'conta.changePassword': 'Alterar senha',
    'conta.signOut': 'Sair da conta',
    'conta.signOutTitle': 'Sair da conta?',
    'conta.signOutText': 'Suas aventuras continuam salvas neste aparelho e na nuvem. Você poderá entrar novamente quando quiser.',
    'conta.deleteAccount': 'Excluir minha conta',
    'conta.deleteTitle': 'Excluir conta permanentemente?',
    'conta.deleteText': 'Isso apaga sua conta, suas aventuras salvas, seu perfil e sua pontuação no ranking. Não dá para desfazer.',
    'conta.deletePassword': 'Confirme sua senha atual para excluir',
    'conta.currentPassword': 'Senha atual',
    'conta.newPassword': 'Nova senha',
    'conta.confirmPassword': 'Confirmar nova senha',
    'conta.newEmail': 'Novo e-mail',
    'conta.passwordsDontMatch': 'As senhas não coincidem.',
    'conta.passwordChanged': 'Senha atualizada.',
    'conta.emailChanged': 'E-mail atualizado.',
    'conta.save': 'Salvar',
    'conta.cancel': 'Cancelar',
    'conta.confirmDelete': 'Excluir conta',
    'conta.processing': 'Aguarde...',
    'conta.passwordRequired': 'Informe sua senha atual.',
    'conta.emailInvalid': 'Informe um e-mail válido.',
    'morte.title': 'Você caiu',
    'morte.text': 'A jornada parecia terminar aqui. Você pode assistir a um anúncio para recuperar metade da vida e continuar de onde parou, ou aceitar o fim e ver o epílogo.',
    'morte.watchAd': 'Assistir anúncio e continuar',
    'morte.rewardHint': 'O prêmio é a chance de continuar a mesma jornada. Você pode aceitar o fim sem assistir.',
    'morte.accept': 'Aceitar o fim',
    'morte.finishing': 'Encerrando a jornada...',
    'anuncio.carregando': 'Carregando anúncio...',
    'anuncio.emAndamento': 'Anúncio em andamento...',
    'anuncio.indisponivel': 'Anúncio indisponível agora',
    'anuncio.tentarDeNovo': 'Tentar carregar de novo',
    'ia.guestFallback':
      'Modo local: entre na sua conta para ter a narração completa. Uma cena local de emergência foi usada.',
    'cena.denunciar': 'Denunciar cena',
    'cena.denunciarTitulo': 'Denunciar esta cena?',
    'cena.denunciarTexto':
      'Escolha o motivo. A cena e o contexto recente serão enviados para revisão.',
    'cena.motivoOfensivo': 'Conteúdo ofensivo',
    'cena.motivoImproprio': 'Conteúdo impróprio',
    'cena.denunciaEnviada': 'Denúncia registrada. Obrigado por avisar.',
    'cena.denunciaErro': 'Não foi possível registrar a denúncia agora.',
    'sobre.adPrivacy': 'Privacidade dos anúncios',
    'sobre.adPrivacyUnavailable':
      'As opções de privacidade de anúncios não estão disponíveis neste momento.',
    'ficha.belongsTo': 'Pertence a {nome}.',
    'ficha.mastery': '{label}: {percent}% · evolui com o uso na história.',
    'config.audio': 'Som e trilha',
    'config.sfx': 'Efeitos sonoros',
    'config.sfxHint':
      'Cliques, novos turnos e resultados de combate tocam efeitos curtos.',
    'config.music': 'Trilha ambiente',
    'config.musicHint':
      'Música suave em loop durante o uso do app. Desligue se preferir silêncio.',
    'config.backup': 'Backup local',
    'backup.hint':
      'Exporte seus personagens, campanhas e preferências em um arquivo de backup ou importe um backup colado abaixo. Suas credenciais de conta não entram no backup.',
    'backup.export': 'Exportar backup',
    'backup.import': 'Importar backup',
    'backup.exportTitle': 'Backup do AnimeIA',
    'backup.importTitle': 'Importar backup',
    'backup.paste': 'Cole aqui o texto do backup exportado:',
    'backup.pastePlaceholder': '{"app":"AnimeIA",...}',
    'backup.confirm': 'Importar',
    'backup.importing': 'Importando...',
    'backup.success':
      '{total} registro(s) importado(s). Volte ao universo para carregar os saves.',
    'backup.error': 'Não foi possível exportar o backup.',
    'backup.errorImport': 'Backup inválido ou corrompido.',
    'ia.offlineFallback':
      'Sem conexão: uma cena local de emergência foi usada. Volte à internet para retomar a narrativa completa.',
    'config.helpTitle': 'Como jogar',
    'config.helpText':
      '• Escolha uma opção ou escreva uma ação livre.\n• O narrador descreve a cena; o jogo valida vida, itens, mundo e poderes.\n• Poderes, habilidades ou armas podem nascer com você ou ser conquistados.\n• Combates iniciados na história são resolvidos pelas regras do jogo: Atacar, Defender ou Fugir.\n• O desafio da semana começa igual para todos; ao fim da semana há prêmio de temporada.\n• O narrador de voz lê a abertura e cada cena nova.',
    'config.about': 'Sobre e privacidade',
    'config.aboutHint': 'Versão, política de privacidade e créditos.',
    'config.version': 'AnimeIA v{version}',
    'config.saved': 'Salvo automaticamente',
    'nav.universos': 'Universos',
    'nav.sobre': 'Sobre',
    'nav.criar': 'Criar personagem',
    'nav.ranking': 'Ranking da semana',
    'login.badge': 'RPG NARRATIVO',
    'login.tagline': 'A história escreve o mundo. Você decide o rumo.',
    'login.account': 'SUA CONTA',
    'login.localMode': 'MODO LOCAL',
    'login.email': 'E-mail',
    'login.password': 'Senha',
    'login.enter': 'Entrar',
    'login.create': 'Criar conta',
    'login.entering': 'Entrando...',
    'login.continue': 'Continuar',
    'login.logout': 'Sair desta conta',
    'login.need': 'Informe e-mail e senha.',
    'login.guest': 'Jogar sem conta',
    'login.guestHint':
      'Modo local: narração de emergência, salva neste dispositivo. Entre depois para sincronizar.',
    'login.firebaseOff':
      'A conta online ainda não está disponível aqui. O jogo continua salvando suas aventuras apenas neste dispositivo.',
    'login.localContinue': 'Continuar no modo local',
    'login.noPassword': 'Nenhuma senha é armazenada pelo app.',
    'login.synced': 'Sessão sincronizada com a nuvem.',
    'login.connected': 'Conta conectada',
    'login.footer': 'Nenhuma escolha é pequena quando a história está ouvindo.',
    'home.brandSub': 'RPG narrativo de anime',
    'home.title': 'Qual universo você vai explorar?',
    'home.subtitle':
      'Escolha um universo e comece uma história que muda com suas escolhas.',
    'home.simpleStep1t': 'Entre na história',
    'home.simpleStep1s': 'Um protagonista pronto, sem criar ficha',
    'home.step1t': 'Escolha o universo',
    'home.step1s': 'Cada anime tem seus poderes e história',
    'home.step2t': 'Defina o modo',
    'home.step2s': 'Simples entra direto na história; RPG cria a ficha completa',
    'home.step3t': 'Mude a história',
    'home.step3s': 'Suas escolhas mudam o mundo e ficam salvas',
    'home.available': 'DISPONÍVEL',
    'home.enter': 'Entrar no universo',
    'home.soonTitle': 'Novos universos em breve',
    'home.soonText':
      'A arquitetura já aceita outros animes. Novos universos entram como conteúdo, sem reescrever as telas.',
    'home.about': 'Sobre · Privacidade',
    'home.fan': 'Sem vínculo oficial com os detentores das obras representadas.',
    'home.version': 'AnimeIA v{version} · projeto de fã',
    'home.notifications': 'Notificações',
    'home.notificationsSub': 'Avisos do app neste dispositivo',
    'home.noNotifications': 'Nenhuma novidade por aqui.',
    'home.close': 'Fechar',
    'home.newChallengeTitle': 'Novo desafio da semana',
    'home.newChallengeText':
      'A semana {semana} começou. Um novo início está disponível.',
    'home.account': 'Conta',
    'modo.title': 'Modo de jogo',
    'modo.chooseHint':
      'Escolha como quer jogar neste universo. Você pode mudar depois em Configurações.',
    'modo.simple': 'Simples',
    'modo.rpg': 'RPG',
    'modo.simpleHint':
      'Entra direto na história com um protagonista pronto. Sem criar ficha nem escolher atributos.',
    'modo.rpgHint':
      'Criação completa: nome, estilo de luta, atributos e poderes de nascimento.',
    'modo.configHint':
      'O modo Simples é o padrão e pula a criação de personagem. O modo RPG abre a criação completa.',
    'modo.activeSimple':
      'Modo Simples: novas aventuras entram direto na história.',
    'modo.activeRpg':
      'Modo RPG: novas aventuras abrem a criação completa.',
    'modo.newQuick': 'Nova aventura rápida',
    'modo.newRpg': 'Nova aventura',
    'modo.nameTitle': 'Qual é o seu nome?',
    'modo.nameHint':
      'Escolha o nome do protagonista para começar direto no modo Simples.',
    'modo.namePlaceholder': 'Ex.: Rina',
    'modo.nameStart': 'Começar aventura',
    'modo.nameCancel': 'Cancelar',
    'modo.creating': 'Preparando sua aventura...',
    'modo.error': 'Não foi possível iniciar a aventura agora.',
    'modo.defaultName': 'Protagonista',
    'onboarding.1t': 'Crie seu protagonista',
    'onboarding.1x':
      'No modo Simples você entra direto na história com um protagonista pronto. No modo RPG você escolhe estilo de luta, atributos e poderes de nascimento.',
    'onboarding.2t': 'Escolha o caminho',
    'onboarding.2x':
      'Cada ação e escolha muda o mundo. O narrador descreve a cena, mas as regras, a vida e o estado do mundo são decididos pelo jogo.',
    'onboarding.3t': 'Desafio e ranking',
    'onboarding.3x':
      'Toda semana um início igual para todos. Jogue com sua conta, compartilhe momentos e suba no ranking do desafio.',
    'onboarding.next': 'Próximo',
    'onboarding.start': 'Começar aventura',
    'onboarding.skip': 'Pular introdução',
    'ranking.kicker': 'DESAFIO DA SEMANA',
    'ranking.title': 'Ranking',
    'ranking.subtitle': '{semana} · quem foi mais longe nesta semana',
    'ranking.classification': 'Classificação',
    'ranking.loading': 'Consultando o ranking...',
    'ranking.emptyTitle': 'Ninguém pontuou ainda',
    'ranking.emptyText':
      'Jogue o desafio da semana com sua conta para aparecer aqui. A pontuação é enviada a cada turno.',
    'ranking.you': 'VOCÊ',
    'ranking.level': 'Nível {nivel}',
    'ranking.turns': 'TURNOS',
    'ranking.yours': 'Sua pontuação',
    'ranking.enter': 'Entrar para pontuar no ranking',
    'ranking.points': 'PONTOS',
    'ranking.detail':
      'Nível {nivel} · {turnos} turnos · bônus +{bonus}%',
    'ranking.detailOne':
      'Nível {nivel} · 1 turno · bônus +{bonus}%',
    'ranking.streakTitle': 'Chama de {dias} dias',
    'ranking.streakTitleOne': 'Chama de 1 dia',
    'ranking.streakEmptyTitle': 'Acenda sua chama',
    'ranking.streakToday': 'Você já jogou hoje. A chama está acesa.',
    'ranking.streakPending': 'Jogue 1 turno hoje para manter a chama.',
    'ranking.streakEmptyText':
      'Jogue 1 turno por dia para acender a chama e ganhar até +50% no ranking.',
    'ranking.bonusWeek': '+{bonus}% nesta semana',
    'ranking.streakBest': 'Recorde: {dias} dias',
    'ranking.streakBestOne': 'Recorde: 1 dia',
    'ranking.yourStanding': 'SUA POSIÇÃO',
    'ranking.positionLine': 'Você está em {posicao}º lugar',
    'ranking.gapNext':
      'Faltam {pontos} pontos para alcançar o {posicao}º lugar.',
    'ranking.gapTop': 'Faltam {pontos} pontos para entrar no Top 20.',
    'ranking.leading':
      'Você lidera o ranking. Volte amanhã para manter a chama!',
    'ranking.keepPlaying': 'Continue jogando o desafio para subir.',
    'ranking.noScore':
      'Jogue o desafio desta semana para entrar no ranking.',
    'ranking.chip': 'Chama de {dias} dias · +{bonus}% no ranking',
    'ranking.chipOne': 'Chama de 1 dia · +{bonus}% no ranking',
    'ranking.weekBonus':
      'Dias ativos nesta semana: {dias} · bônus +{bonus}% no ranking',
    'ranking.weekBonusNone':
      'Jogue 1 turno por dia para ganhar até +50% no ranking.',
    'combate.title': 'Combate',
    'combate.engine': 'Combate resolvido pelas regras do jogo',
    'combate.enemy': 'Inimigo',
    'combate.enemyHealth': 'Vida do inimigo',
    'combate.attack': 'Atacar',
    'combate.defend': 'Defender',
    'combate.flee': 'Fugir',
    'combate.turn': 'Turno {turno}',
    'combate.continue': 'Seguir em frente',
    'combate.observe': 'Observar ao redor',
    'combate.eventVictory': 'O jogador venceu {nome} em combate.',
    'combate.eventFlee': 'O jogador fugiu do combate contra {nome}.',
    'combate.eventDefeat': 'O jogador foi derrotado por {nome} em combate.',
    'combate.npcDefeated': 'Foi derrotado pelo jogador em combate.',
    'combate.reward':
      'Recompensa de vitória: +{xp} XP e +{moeda} {moedaNome}.',
    'temporada.title': 'Temporada do desafio',
    'temporada.closed': 'Temporada {semana} encerrada',
    'temporada.tierCampeao': 'Campeão da temporada',
    'temporada.tierPodio': 'Pódio da temporada',
    'temporada.tierTop10': 'Top 10 da temporada',
    'temporada.tierParticipante': 'Participante da temporada',
    'temporada.position': 'Posição {posicao} no ranking',
    'temporada.participated': 'Você participou do desafio desta semana.',
    'temporada.prize': '+{xp} XP e +{moeda} {moedaNome}',
    'temporada.claim': 'Resgatar prêmio',
    'temporada.claimed': 'Prêmio recebido',
    'temporada.needCharacter':
      'Crie ou continue uma aventura para receber o prêmio da temporada.',
    'temporada.claimSuccessTitle': 'Prêmio da temporada',
    'temporada.claimSuccess':
      'Você recebeu +{xp} XP e +{moeda} {moedaNome}.',
    'temporada.levelUp': 'Você subiu de nível!',
    'temporada.rules':
      'Ao fim de cada semana, participantes recebem XP e {moedaNome} extras; top 10, pódio e campeão ganham bônus maiores.',
    'temporada.error': 'Não foi possível resgatar o prêmio agora.',
    'sobre.version': 'VERSÃO {version}',
    'sobre.fanTag': 'PROJETO DE FÃ',
    'sobre.artCredits':
      'Artes de capa: imagens promocionais oficiais dos animes, © seus respectivos detentores.',
    'sobre.desc':
      'Um RPG narrativo por texto: crie um protagonista original, ganhe poderes, habilidades e armas, e mude o mundo turno a turno. O narrador conduz a história, mas as regras e o estado do mundo são decididos pelo jogo.',
    'sobre.privacyTitle': 'Privacidade e dados',
    'sobre.p1':
      'A conta é opcional: dá para jogar como convidado, salvando só neste dispositivo.',
    'sobre.p2':
      'Com conta, seu e-mail, nome, foto de perfil opcional e progresso ficam guardados na nuvem para sincronizar entre instalações.',
    'sobre.p3':
      'Inícios compartilhados são públicos: título, contexto, nome do autor (da conta ou do personagem) e abertura.',
    'sobre.p4':
      'O narrador recebe o contexto da aventura (personagem, mundo e última ação) para escrever a cena.',
    'sobre.p5':
      'A telemetria de funil fica no aparelho; com conta conectada, os contadores também são espelhados no seu usuário, sem dados de terceiros.',
    'sobre.p6': 'O app exibe anúncios do Google AdMob (banner e um anúncio premiado opcional). O SDK do AdMob pode usar identificador de publicidade e dados do dispositivo para exibir e medir anúncios, conforme o seu consentimento. Nada é vendido.',
    'sobre.deletePrefix':
      'Você pode excluir sua conta em Ajustes > Conta, confirmando a senha atual. Se preferir, escreva para',
    'sobre.deleteSuffix': 'Resposta em até 30 dias.',
    'sobre.contact': 'Falar sobre privacidade',
    'sobre.fanTitle': 'Projeto de fã',
    'sobre.fanText':
      'O AnimeIA não tem vínculo oficial com os detentores dos direitos das obras representadas. Personagens, locais e poderes canônicos pertencem aos seus autores. O conteúdo original de cada campanha é criado pela aventura.',
    'sobre.rodape': 'AnimeIA v{version} · projeto de fã',
    'sobre.language': 'Idioma',
    'sobre.langHint':
      'Idioma da interface e da narração. O narrador escreve no idioma escolhido.',
  },
  en: {
    'tabs.historia': 'Story',
    'tabs.historico': 'History',
    'tabs.inicios': 'Starts',
    'tabs.config': 'Settings',
    'tabs.ficha': 'Sheet',
    'tabs.missoes': 'Missions',
    'tabs.relacoes': 'Relations',
    'tabs.exit': 'Exit',
    'tabs.exitHint': 'Leave campaign',
    'tabs.inicio': 'Home',
    'tabs.ranking': 'Ranking',
    'nav.back': 'Back',
    'nav.universe': 'Universe',
    'relacoes.title': 'Relations & group',
    'relacoes.subtitle':
      'Who walks with you, who remembers you and who wants your end.',
    'relacoes.crew': 'Your group',
    'relacoes.crewEmpty': 'You do not have a fixed group yet.',
    'relacoes.island': 'Current island',
    'relacoes.bounty': 'Bounty',
    'relacoes.allies': 'Allies',
    'relacoes.enemies': 'Enemies',
    'relacoes.npcs': 'Characters who remember you',
    'relacoes.empty': 'No memorable face has crossed your path yet.',
    'relacoes.ally': 'Ally',
    'relacoes.hostile': 'Hostile',
    'relacoes.neutral': 'Neutral',
    'relacoes.recruit': 'Recruit',
    'relacoes.makeAlly': 'Ally',
    'relacoes.makeEnemy': 'Enemy',
    'relacoes.neutralize': 'Neutral',
    'relacoes.relationSaved': 'Relationship updated.',
    'relacoes.relationError': 'Could not save the relationship right now.',
    'historia.options': 'Options',
    'historia.optionsHint':
      'Status, sheet, missions, inventory, sharing and narrator.',
    'config.title': 'Settings',
    'config.subtitle':
      'Adjust language, narrator and your account. Preferences are saved on this device.',
    'config.quickNav': 'Jump to',
    'config.quickAppearance': 'Appearance',
    'config.quickGame': 'Game',
    'config.quickAudio': 'Sound',
    'config.quickLanguage': 'Language',
    'config.quickNarrator': 'Voice',
    'config.quickNotifications': 'Alerts',
    'config.quickAccount': 'Account',
    'config.quickHelp': 'Help',
    'config.language': 'App language',
    'config.languageHint':
      'Defaults to your device language. You can change it anytime.',
    'config.narrator': 'Voice narrator',
    'config.narratorHint':
      'When on, the narrator reads each scene aloud during the story.',
    'config.narratorBeta':
      'No Android speech engine was found. Install or enable Google Text-to-Speech in device settings to hear narration.',
    'config.sysNotifications': 'System notifications',
    'config.sysNotificationsHint':
      'Daily reminders outside the app (8 PM) to continue your adventure.',
    'config.sysNotificationsBeta':
      'This APK does not include the system notifications module. The in-app bell still works.',
    'config.sysNotificationsBlocked':
      'Notification permission was not granted. Enable it in Android settings.',
    'config.appearance': 'Appearance',
    'config.appearanceHint':
      'Display mode reloads the interface to apply the theme; your adventure stays saved.',
    'config.mode': 'Display mode',
    'config.modeClaro': 'Light',
    'config.modeEscuro': 'Dark',
    'config.modeLeitura': 'Reading',
    'config.fontSize': 'Font size',
    'config.fontSmall': 'Small',
    'config.fontNormal': 'Normal',
    'config.fontLarge': 'Large',
    'config.fontXLarge': 'Extra large',
    'config.narratorOn': 'On',
    'config.narratorOff': 'Off',
    'config.voice': 'Narrator voice',
    'config.voiceHint':
      'Pick a voice installed for the app language ({idioma}). Each language keeps its own choice.',
    'config.voiceAuto': 'Automatic (system default)',
    'config.voiceLoading': 'Loading device voices...',
    'config.voiceEmpty':
      'No extra voices found for this language. The system default voice will be used.',
    'config.voiceOffline': 'Offline',
    'config.voiceNetwork': 'Network',
    'config.voiceTest': 'Play sample',
    'config.speed': 'Voice speed',
    'config.speedSlow': 'Slow',
    'config.speedNormal': 'Normal',
    'config.speedFast': 'Fast',
    'config.speedVeryFast': 'Very fast',
    'config.account': 'Account',
    'config.signedAs': 'You are signed in as',
    'config.guest': 'You are playing as a guest.',
    'config.signIn': 'Sign in or create account',
    'config.deleteAccount': 'Delete my account',
    'config.deleteTitle': 'Delete account?',
    'config.deleteText':
      'This deletes the synced account data (characters, campaigns and shared starts). Local saves on this device remain.',
    'config.deleteConfirm': 'Delete',
    'config.cancel': 'Cancel',
    'config.deleteSuccess': 'Account deleted.',
    'conta.title': 'My account',
    'conta.manage': 'Manage account',
    'conta.guestTitle': 'You are playing as a guest',
    'conta.guestText': 'Sign in or create an account to appear in the ranking with your name and photo.',
    'conta.signIn': 'Sign in or create account',
    'conta.profile': 'Public profile',
    'conta.changePhoto': 'Change photo',
    'conta.removePhoto': 'Remove photo',
    'conta.photoSaved': 'Photo updated.',
    'conta.photoError': 'Could not use that image. Try another one.',
    'conta.photoBig': 'The image is too large. Choose another photo.',
    'conta.name': 'Display name',
    'conta.namePlaceholder': 'How you want to appear in the ranking',
    'conta.saveName': 'Save name',
    'conta.nameSaved': 'Name updated.',
    'conta.nameInvalid': 'The name must be 2 to 30 characters long.',
    'conta.email': 'Email',
    'conta.changeEmail': 'Change email',
    'conta.changePassword': 'Change password',
    'conta.signOut': 'Sign out',
    'conta.signOutTitle': 'Sign out?',
    'conta.signOutText': 'Your adventures stay saved on this device and in the cloud. You can sign in again anytime.',
    'conta.deleteAccount': 'Delete my account',
    'conta.deleteTitle': 'Delete account permanently?',
    'conta.deleteText': 'This deletes your account, saved adventures, profile and ranking score. It cannot be undone.',
    'conta.deletePassword': 'Confirm your current password to delete',
    'conta.currentPassword': 'Current password',
    'conta.newPassword': 'New password',
    'conta.confirmPassword': 'Confirm new password',
    'conta.newEmail': 'New email',
    'conta.passwordsDontMatch': 'Passwords do not match.',
    'conta.passwordChanged': 'Password updated.',
    'conta.emailChanged': 'Email updated.',
    'conta.save': 'Save',
    'conta.cancel': 'Cancel',
    'conta.confirmDelete': 'Delete account',
    'conta.processing': 'Please wait...',
    'conta.passwordRequired': 'Enter your current password.',
    'conta.emailInvalid': 'Enter a valid email.',
    'morte.title': 'You fell',
    'morte.text': 'The journey seemed to end here. You can watch an ad to recover half your health and continue where you stopped, or accept the end and see the epilogue.',
    'morte.watchAd': 'Watch ad and continue',
    'morte.rewardHint': 'The reward is the chance to continue the same journey. You can accept the end without watching.',
    'morte.accept': 'Accept the end',
    'morte.finishing': 'Ending the journey...',
    'anuncio.carregando': 'Loading ad...',
    'anuncio.emAndamento': 'Ad in progress...',
    'anuncio.indisponivel': 'Ad unavailable right now',
    'anuncio.tentarDeNovo': 'Try loading again',
    'ia.guestFallback':
      'Local mode: sign in for the full narration. A local emergency scene was used.',
    'cena.denunciar': 'Report scene',
    'cena.denunciarTitulo': 'Report this scene?',
    'cena.denunciarTexto':
      'Choose a reason. The scene and recent context will be sent for review.',
    'cena.motivoOfensivo': 'Offensive content',
    'cena.motivoImproprio': 'Improper content',
    'cena.denunciaEnviada': 'Report submitted. Thanks for letting us know.',
    'cena.denunciaErro': 'Could not submit the report right now.',
    'sobre.adPrivacy': 'Ad privacy',
    'sobre.adPrivacyUnavailable':
      'Ad privacy options are not available right now.',
    'ficha.belongsTo': 'Belongs to {nome}.',
    'ficha.mastery': 'Mastery: {percent}% · grows with use in the story.',
    'config.audio': 'Sound and music',
    'config.sfx': 'Sound effects',
    'config.sfxHint':
      'Clicks, new turns and combat results play short sound effects.',
    'config.music': 'Ambient music',
    'config.musicHint':
      'Soft looping music while using the app. Turn it off if you prefer silence.',
    'config.backup': 'Local backup',
    'backup.hint':
      'Export your characters, campaigns and preferences to a backup file or import a pasted backup below. Your account credentials are never included.',
    'backup.export': 'Export backup',
    'backup.import': 'Import backup',
    'backup.exportTitle': 'AnimeIA backup',
    'backup.importTitle': 'Import backup',
    'backup.paste': 'Paste the exported backup text below:',
    'backup.pastePlaceholder': '{"app":"AnimeIA",...}',
    'backup.confirm': 'Import',
    'backup.importing': 'Importing...',
    'backup.success':
      '{total} record(s) imported. Go back to the universe to load the saves.',
    'backup.error': 'Could not export the backup.',
    'backup.errorImport': 'Invalid or corrupted backup.',
    'ia.offlineFallback':
      'No connection: a local emergency scene was used. Return online to resume the full narrative.',
    'config.helpTitle': 'How to play',
    'config.helpText':
      '• Pick a choice or write a free action.\n• The narrator describes the scene; the game validates health, items, world and powers.\n• Powers, skills or weapons can start with you or be earned.\n• Combats started in the story are resolved by the game rules: Attack, Defend or Flee.\n• The weekly challenge starts the same for everyone; at the end of the week there is a season reward.\n• The voice narrator reads the opening and every new scene.',
    'config.about': 'About and privacy',
    'config.aboutHint': 'Version, privacy policy and credits.',
    'config.version': 'AnimeIA v{version}',
    'config.saved': 'Saved automatically',
    'nav.universos': 'Universes',
    'nav.sobre': 'About',
    'nav.criar': 'Create character',
    'nav.ranking': 'Weekly ranking',
    'login.badge': 'NARRATIVE RPG',
    'login.tagline': 'The story writes the world. You choose the course.',
    'login.account': 'YOUR ACCOUNT',
    'login.localMode': 'LOCAL MODE',
    'login.email': 'Email',
    'login.password': 'Password',
    'login.enter': 'Sign in',
    'login.create': 'Create account',
    'login.entering': 'Signing in...',
    'login.continue': 'Continue',
    'login.logout': 'Sign out',
    'login.need': 'Enter your email and password.',
    'login.guest': 'Play without an account',
    'login.guestHint': 'Local mode: emergency narration, saved on this device. Sign in later to sync.',
    'login.firebaseOff':
      'Online accounts are not available here yet. Your adventures are saved on this device only.',
    'login.localContinue': 'Continue in local mode',
    'login.noPassword': 'No password is stored by the app.',
    'login.synced': 'Session synced with the cloud.',
    'login.connected': 'Connected account',
    'login.footer': 'No choice is small when the story is listening.',
    'home.brandSub': 'Anime narrative RPG',
    'home.title': 'Which universe will you explore?',
    'home.subtitle':
      'Pick a universe and start a story that changes with your choices.',
    'home.simpleStep1t': 'Enter the story',
    'home.simpleStep1s': 'A ready-made protagonist, no sheet setup',
    'home.step1t': 'Choose the universe',
    'home.step1s': 'Each anime has its own powers and story',
    'home.step2t': 'Pick the mode',
    'home.step2s': 'Simple jumps into the story; RPG builds the full sheet',
    'home.step3t': 'Change the story',
    'home.step3s': 'Your choices change the world and are saved',
    'home.available': 'AVAILABLE',
    'home.enter': 'Enter the universe',
    'home.soonTitle': 'New universes coming soon',
    'home.soonText':
      'The architecture already supports other anime. New universes are content, not new screens.',
    'home.about': 'About · Privacy',
    'home.fan': 'Not affiliated with the rights holders of the works represented.',
    'home.version': 'AnimeIA v{version} · fan project',
    'home.notifications': 'Notifications',
    'home.notificationsSub': 'In-app notices on this device',
    'home.noNotifications': 'Nothing new here yet.',
    'home.close': 'Close',
    'home.newChallengeTitle': 'New weekly challenge',
    'home.newChallengeText':
      'Week {semana} has started. A new shared start is available.',
    'home.account': 'Account',
    'modo.title': 'Game mode',
    'modo.chooseHint':
      'Choose how you want to play in this universe. You can change it later in Settings.',
    'modo.simple': 'Simple',
    'modo.rpg': 'RPG',
    'modo.simpleHint':
      'Jump straight into the story with a ready-made protagonist. No sheet or attribute setup.',
    'modo.rpgHint':
      'Full creation: name, fighting style, attributes and birth powers.',
    'modo.configHint':
      'Simple mode is the default and skips character creation. RPG mode opens the full creation flow.',
    'modo.activeSimple':
      'Simple mode: new adventures jump straight into the story.',
    'modo.activeRpg':
      'RPG mode: new adventures open the full creation flow.',
    'modo.newQuick': 'New quick adventure',
    'modo.newRpg': 'New adventure',
    'modo.nameTitle': 'What is your name?',
    'modo.nameHint':
      'Choose the protagonist name to start right away in Simple mode.',
    'modo.namePlaceholder': 'E.g.: Rina',
    'modo.nameStart': 'Start adventure',
    'modo.nameCancel': 'Cancel',
    'modo.creating': 'Preparing your adventure...',
    'modo.error': 'Could not start the adventure right now.',
    'modo.defaultName': 'Protagonist',
    'onboarding.1t': 'Create your protagonist',
    'onboarding.1x':
      'In Simple mode you jump straight into the story with a ready-made protagonist. In RPG mode you choose fighting style, attributes and birth powers.',
    'onboarding.2t': 'Choose the path',
    'onboarding.2x':
      'Every action and choice changes the world. The narrator describes the scene, but the game decides rules, health and the world state.',
    'onboarding.3t': 'Challenge and ranking',
    'onboarding.3x':
      'Every week everyone starts from the same point. Play with your account, share moments and climb the challenge ranking.',
    'onboarding.next': 'Next',
    'onboarding.start': 'Start adventure',
    'onboarding.skip': 'Skip intro',
    'ranking.kicker': 'WEEKLY CHALLENGE',
    'ranking.title': 'Ranking',
    'ranking.subtitle': '{semana} · who went the farthest this week',
    'ranking.classification': 'Standings',
    'ranking.loading': 'Loading ranking...',
    'ranking.emptyTitle': 'No scores yet',
    'ranking.emptyText':
      'Play the weekly challenge with your account to appear here. Your score is sent after every turn.',
    'ranking.you': 'YOU',
    'ranking.level': 'Level {nivel}',
    'ranking.turns': 'TURNS',
    'ranking.yours': 'Your score',
    'ranking.enter': 'Sign in to join the ranking',
    'ranking.points': 'POINTS',
    'ranking.detail': 'Level {nivel} · {turnos} turns · +{bonus}% bonus',
    'ranking.detailOne': 'Level {nivel} · 1 turn · +{bonus}% bonus',
    'ranking.streakTitle': '{dias}-day streak',
    'ranking.streakTitleOne': '1-day streak',
    'ranking.streakEmptyTitle': 'Light your flame',
    'ranking.streakToday': 'You already played today. The flame is lit.',
    'ranking.streakPending': 'Play 1 turn today to keep the flame alive.',
    'ranking.streakEmptyText':
      'Play 1 turn a day to light your flame and earn up to +50% in the ranking.',
    'ranking.bonusWeek': '+{bonus}% this week',
    'ranking.streakBest': 'Best: {dias} days',
    'ranking.streakBestOne': 'Best: 1 day',
    'ranking.yourStanding': 'YOUR STANDING',
    'ranking.positionLine': 'You are #{posicao} in the ranking',
    'ranking.gapNext': 'You need {pontos} more points to reach #{posicao}.',
    'ranking.gapTop': 'You need {pontos} more points to enter the Top 20.',
    'ranking.leading':
      'You lead the ranking. Come back tomorrow to keep the flame alive!',
    'ranking.keepPlaying': 'Keep playing the challenge to climb.',
    'ranking.noScore': "Play this week's challenge to join the ranking.",
    'ranking.chip': '{dias}-day streak · +{bonus}% in the ranking',
    'ranking.chipOne': '1-day streak · +{bonus}% in the ranking',
    'ranking.weekBonus':
      'Active days this week: {dias} · +{bonus}% ranking bonus',
    'ranking.weekBonusNone':
      'Play 1 turn a day to earn up to +50% in the ranking.',
    'combate.title': 'Combat',
    'combate.engine': 'Combat resolved by the game rules',
    'combate.enemy': 'Enemy',
    'combate.enemyHealth': 'Enemy health',
    'combate.attack': 'Attack',
    'combate.defend': 'Defend',
    'combate.flee': 'Flee',
    'combate.turn': 'Turn {turno}',
    'combate.continue': 'Move on',
    'combate.observe': 'Look around',
    'combate.eventVictory': 'The player defeated {nome} in combat.',
    'combate.eventFlee': 'The player fled from the fight against {nome}.',
    'combate.eventDefeat': 'The player was defeated by {nome} in combat.',
    'combate.npcDefeated': 'Was defeated by the player in combat.',
    'combate.reward':
      'Victory reward: +{xp} XP and +{moeda} {moedaNome}.',
    'temporada.title': 'Challenge season',
    'temporada.closed': 'Season {semana} closed',
    'temporada.tierCampeao': 'Season champion',
    'temporada.tierPodio': 'Season podium',
    'temporada.tierTop10': 'Season top 10',
    'temporada.tierParticipante': 'Season participant',
    'temporada.position': 'Ranking position {posicao}',
    'temporada.participated': "You took part in this week's challenge.",
    'temporada.prize': '+{xp} XP and +{moeda} {moedaNome}',
    'temporada.claim': 'Claim reward',
    'temporada.claimed': 'Reward claimed',
    'temporada.needCharacter':
      'Create or continue an adventure to receive the season reward.',
    'temporada.claimSuccessTitle': 'Season reward',
    'temporada.claimSuccess':
      'You received +{xp} XP and +{moeda} {moedaNome}.',
    'temporada.levelUp': 'You leveled up!',
    'temporada.rules':
      'At the end of each week, participants earn extra XP and {moedaNome}; top 10, podium and champion get bigger bonuses.',
    'temporada.error': 'Could not claim the reward right now.',
    'sobre.version': 'VERSION {version}',
    'sobre.fanTag': 'FAN PROJECT',
    'sobre.artCredits':
      'Cover art: official promotional images of the anime, © their respective rights holders.',
    'sobre.desc':
      'A text narrative RPG: create an original protagonist, gain powers, skills and weapons, and change the world turn by turn. The narrator guides the story, but the game decides rules and world state.',
    'sobre.privacyTitle': 'Privacy and data',
    'sobre.p1':
      'An account is optional: you can play as a guest, saving only on this device.',
    'sobre.p2':
      'With an account, your email, display name, optional profile photo and progress are stored in the cloud to sync across installs.',
    'sobre.p3':
      'Shared starts are public: title, context, author name (account or character) and opening.',
    'sobre.p4':
      'The narrator receives the adventure context (character, world and last action) to write the scene.',
    'sobre.p5':
      'Funnel telemetry stays on the device; when signed in, counters are also mirrored to your user, with no third-party data.',
    'sobre.p6': 'The app shows Google AdMob ads (a banner and an optional rewarded ad). The AdMob SDK may use advertising ID and device data to serve and measure ads, as permitted by your consent. Nothing is sold.',
    'sobre.deletePrefix': 'You can delete your account in Settings > Account by confirming your current password. You may also email',
    'sobre.deleteSuffix': 'We reply within 30 days.',
    'sobre.contact': 'Contact about privacy',
    'sobre.fanTitle': 'Fan project',
    'sobre.fanText':
      'AnimeIA is not affiliated with the rights holders of the works represented. Canon characters, places and powers belong to their authors. Original campaign content is created by each adventure.',
    'sobre.rodape': 'AnimeIA v{version} · fan project',
    'sobre.language': 'Language',
    'sobre.langHint':
      'Interface and narration language. The narrator writes in the chosen language.',
  },
  es: {
    'tabs.historia': 'Historia',
    'tabs.historico': 'Historial',
    'tabs.inicios': 'Inicios',
    'tabs.config': 'Ajustes',
    'tabs.ficha': 'Ficha',
    'tabs.missoes': 'Misiones',
    'tabs.relacoes': 'Relaciones',
    'tabs.exit': 'Salir',
    'tabs.exitHint': 'Salir de la campaña',
    'tabs.inicio': 'Inicio',
    'tabs.ranking': 'Ranking',
    'nav.back': 'Volver',
    'nav.universe': 'Universo',
    'relacoes.title': 'Relaciones y grupo',
    'relacoes.subtitle':
      'Quién camina contigo, quién te recuerda y quién quiere tu fin.',
    'relacoes.crew': 'Tu grupo',
    'relacoes.crewEmpty': 'Todavía no tienes un grupo fijo.',
    'relacoes.island': 'Isla actual',
    'relacoes.bounty': 'Recompensa',
    'relacoes.allies': 'Aliados',
    'relacoes.enemies': 'Enemigos',
    'relacoes.npcs': 'Personajes que te recuerdan',
    'relacoes.empty': 'Ninguna cara memorable cruzó tu camino todavía.',
    'relacoes.ally': 'Aliado',
    'relacoes.hostile': 'Hostil',
    'relacoes.neutral': 'Neutral',
    'relacoes.recruit': 'Reclutar',
    'relacoes.makeAlly': 'Aliado',
    'relacoes.makeEnemy': 'Enemigo',
    'relacoes.neutralize': 'Neutral',
    'relacoes.relationSaved': 'Relación actualizada.',
    'relacoes.relationError': 'No se pudo guardar la relación ahora.',
    'historia.options': 'Opciones',
    'historia.optionsHint':
      'Estado, ficha, misiones, inventario, compartir y narrador.',
    'config.title': 'Configuración',
    'config.subtitle':
      'Ajusta el idioma, el narrador y tu cuenta. Las preferencias se guardan en este dispositivo.',
    'config.quickNav': 'Ir a',
    'config.quickAppearance': 'Apariencia',
    'config.quickGame': 'Juego',
    'config.quickAudio': 'Sonido',
    'config.quickLanguage': 'Idioma',
    'config.quickNarrator': 'Voz',
    'config.quickNotifications': 'Avisos',
    'config.quickAccount': 'Cuenta',
    'config.quickHelp': 'Ayuda',
    'config.language': 'Idioma de la app',
    'config.languageHint':
      'El valor por defecto sigue el idioma del dispositivo. Puedes cambiarlo cuando quieras.',
    'config.narrator': 'Narrador de voz',
    'config.narratorHint':
      'Cuando está activo, el narrador lee la escena en voz alta durante la historia.',
    'config.narratorBeta':
      'No se encontró ningún motor de voz de Android. Instala o activa Google Text-to-Speech en los ajustes del dispositivo para oír la narración.',
    'config.sysNotifications': 'Notificaciones del sistema',
    'config.sysNotificationsHint':
      'Recordatorios diarios fuera de la app (20h) para continuar tu aventura.',
    'config.sysNotificationsBeta':
      'Este APK no incluye el módulo de notificaciones del sistema. La campana interna sigue funcionando.',
    'config.sysNotificationsBlocked':
      'No se concedió el permiso de notificaciones. Actívalo en los ajustes de Android.',
    'config.appearance': 'Apariencia',
    'config.appearanceHint':
      'El modo de visualización recarga la interfaz para aplicar el tema; tu aventura sigue guardada.',
    'config.mode': 'Modo de visualización',
    'config.modeClaro': 'Claro',
    'config.modeEscuro': 'Oscuro',
    'config.modeLeitura': 'Lectura',
    'config.fontSize': 'Tamaño de fuente',
    'config.fontSmall': 'Pequeña',
    'config.fontNormal': 'Normal',
    'config.fontLarge': 'Grande',
    'config.fontXLarge': 'Muy grande',
    'config.narratorOn': 'Activado',
    'config.narratorOff': 'Desactivado',
    'config.voice': 'Voz del narrador',
    'config.voiceHint':
      'Elige una voz instalada para el idioma de la app ({idioma}). Cada idioma guarda su propia elección.',
    'config.voiceAuto': 'Automática (predeterminada del sistema)',
    'config.voiceLoading': 'Cargando voces del dispositivo...',
    'config.voiceEmpty':
      'No se encontraron voces extra para este idioma. El sistema usará la voz predeterminada.',
    'config.voiceOffline': 'Sin conexión',
    'config.voiceNetwork': 'Red',
    'config.voiceTest': 'Escuchar ejemplo',
    'config.speed': 'Velocidad de la voz',
    'config.speedSlow': 'Lenta',
    'config.speedNormal': 'Normal',
    'config.speedFast': 'Rápida',
    'config.speedVeryFast': 'Muy rápida',
    'config.account': 'Cuenta',
    'config.signedAs': 'Has iniciado sesión como',
    'config.guest': 'Estás jugando como invitado.',
    'config.signIn': 'Entrar o crear cuenta',
    'config.deleteAccount': 'Eliminar mi cuenta',
    'config.deleteTitle': '¿Eliminar cuenta?',
    'config.deleteText':
      'Esto borra los datos sincronizados de la cuenta (personajes, campañas e inicios compartidos). Los guardados locales de este dispositivo se mantienen.',
    'config.deleteConfirm': 'Eliminar',
    'config.cancel': 'Cancelar',
    'config.deleteSuccess': 'Cuenta eliminada.',
    'conta.title': 'Mi cuenta',
    'conta.manage': 'Gestionar cuenta',
    'conta.guestTitle': 'Estás jugando como invitado',
    'conta.guestText': 'Inicia sesión o crea una cuenta para aparecer en el ranking con tu nombre y foto.',
    'conta.signIn': 'Entrar o crear cuenta',
    'conta.profile': 'Perfil público',
    'conta.changePhoto': 'Cambiar foto',
    'conta.removePhoto': 'Quitar foto',
    'conta.photoSaved': 'Foto actualizada.',
    'conta.photoError': 'No se pudo usar esa imagen. Prueba con otra.',
    'conta.photoBig': 'La imagen es demasiado grande. Elige otra foto.',
    'conta.name': 'Nombre visible',
    'conta.namePlaceholder': 'Cómo quieres aparecer en el ranking',
    'conta.saveName': 'Guardar nombre',
    'conta.nameSaved': 'Nombre actualizado.',
    'conta.nameInvalid': 'El nombre debe tener entre 2 y 30 caracteres.',
    'conta.email': 'Correo',
    'conta.changeEmail': 'Cambiar correo',
    'conta.changePassword': 'Cambiar contraseña',
    'conta.signOut': 'Cerrar sesión',
    'conta.signOutTitle': '¿Cerrar sesión?',
    'conta.signOutText': 'Tus aventuras siguen guardadas en este dispositivo y en la nube. Puedes entrar de nuevo cuando quieras.',
    'conta.deleteAccount': 'Eliminar mi cuenta',
    'conta.deleteTitle': '¿Eliminar la cuenta permanentemente?',
    'conta.deleteText': 'Esto borra tu cuenta, tus aventuras guardadas, tu perfil y tu puntuación en el ranking. No se puede deshacer.',
    'conta.deletePassword': 'Confirma tu contraseña actual para eliminar',
    'conta.currentPassword': 'Contraseña actual',
    'conta.newPassword': 'Nueva contraseña',
    'conta.confirmPassword': 'Confirmar nueva contraseña',
    'conta.newEmail': 'Nuevo correo',
    'conta.passwordsDontMatch': 'Las contraseñas no coinciden.',
    'conta.passwordChanged': 'Contraseña actualizada.',
    'conta.emailChanged': 'Correo actualizado.',
    'conta.save': 'Guardar',
    'conta.cancel': 'Cancelar',
    'conta.confirmDelete': 'Eliminar cuenta',
    'conta.processing': 'Espera...',
    'conta.passwordRequired': 'Escribe tu contraseña actual.',
    'conta.emailInvalid': 'Escribe un correo válido.',
    'morte.title': 'Has caído',
    'morte.text': 'El viaje parecía terminar aquí. Puedes ver un anuncio para recuperar la mitad de la vida y continuar donde lo dejaste, o aceptar el final y ver el epílogo.',
    'morte.watchAd': 'Ver anuncio y continuar',
    'morte.rewardHint': 'La recompensa es la oportunidad de continuar el mismo viaje. Puedes aceptar el final sin ver el anuncio.',
    'morte.accept': 'Aceptar el final',
    'morte.finishing': 'Terminando el viaje...',
    'anuncio.carregando': 'Cargando anuncio...',
    'anuncio.emAndamento': 'Anuncio en curso...',
    'anuncio.indisponivel': 'Anuncio no disponible ahora',
    'anuncio.tentarDeNovo': 'Intentar cargar de nuevo',
    'ia.guestFallback':
      'Modo local: inicia sesión para tener la narración completa. Se usó una escena local de emergencia.',
    'cena.denunciar': 'Denunciar escena',
    'cena.denunciarTitulo': '¿Denunciar esta escena?',
    'cena.denunciarTexto':
      'Elige el motivo. La escena y el contexto reciente se enviarán para revisión.',
    'cena.motivoOfensivo': 'Contenido ofensivo',
    'cena.motivoImproprio': 'Contenido impropio',
    'cena.denunciaEnviada': 'Denuncia registrada. Gracias por avisar.',
    'cena.denunciaErro': 'No se pudo registrar la denuncia ahora.',
    'sobre.adPrivacy': 'Privacidad de los anuncios',
    'sobre.adPrivacyUnavailable':
      'Las opciones de privacidad de anuncios no están disponibles ahora.',
    'ficha.belongsTo': 'Pertenece a {nome}.',
    'ficha.mastery': 'Maestría: {percent}% · evoluciona con el uso en la historia.',
    'config.audio': 'Sonido y música',
    'config.sfx': 'Efectos de sonido',
    'config.sfxHint':
      'Los clics, nuevos turnos y resultados de combate reproducen efectos cortos.',
    'config.music': 'Música ambiental',
    'config.musicHint':
      'Música suave en bucle mientras usas la app. Desactívala si prefieres silencio.',
    'config.backup': 'Copia de seguridad local',
    'backup.hint':
      'Exporta tus personajes, campañas y preferencias a un archivo de copia o importa una copia pegada abajo. Tus credenciales de cuenta nunca entran en la copia.',
    'backup.export': 'Exportar copia',
    'backup.import': 'Importar copia',
    'backup.exportTitle': 'Copia de AnimeIA',
    'backup.importTitle': 'Importar copia',
    'backup.paste': 'Pega aquí el texto de la copia exportada:',
    'backup.pastePlaceholder': '{"app":"AnimeIA",...}',
    'backup.confirm': 'Importar',
    'backup.importing': 'Importando...',
    'backup.success':
      '{total} registro(s) importado(s). Vuelve al universo para cargar las partidas.',
    'backup.error': 'No se pudo exportar la copia.',
    'backup.errorImport': 'Copia inválida o dañada.',
    'ia.offlineFallback':
      'Sin conexión: se usó una escena local de emergencia. Vuelve a internet para retomar la narrativa completa.',
    'config.helpTitle': 'Cómo jugar',
    'config.helpText':
      '• Elige una opción o escribe una acción libre.\n• El narrador describe la escena; el juego valida vida, objetos, mundo y poderes.\n• Poderes, habilidades o armas pueden nacer contigo o conquistarse.\n• Los combates iniciados en la historia los resuelven las reglas del juego: Atacar, Defender o Huir.\n• El desafío semanal empieza igual para todos; al final de la semana hay premio de temporada.\n• El narrador de voz lee la apertura y cada escena nueva.',
    'config.about': 'Acerca de y privacidad',
    'config.aboutHint': 'Versión, política de privacidad y créditos.',
    'config.version': 'AnimeIA v{version}',
    'config.saved': 'Guardado automáticamente',
    'nav.universos': 'Universos',
    'nav.sobre': 'Acerca de',
    'nav.criar': 'Crear personaje',
    'nav.ranking': 'Ranking semanal',
    'login.badge': 'RPG NARRATIVO',
    'login.tagline': 'La historia escribe el mundo. Tú decides el rumbo.',
    'login.account': 'TU CUENTA',
    'login.localMode': 'MODO LOCAL',
    'login.email': 'Correo',
    'login.password': 'Contraseña',
    'login.enter': 'Entrar',
    'login.create': 'Crear cuenta',
    'login.entering': 'Entrando...',
    'login.continue': 'Continuar',
    'login.logout': 'Cerrar sesión',
    'login.need': 'Ingresa correo y contraseña.',
    'login.guest': 'Jugar sin cuenta',
    'login.guestHint': 'Modo local: narración de emergencia, guardada en este dispositivo. Inicia sesión luego para sincronizar.',
    'login.firebaseOff':
      'La cuenta en línea aún no está disponible aquí. Tus aventuras se guardan solo en este dispositivo.',
    'login.localContinue': 'Continuar en modo local',
    'login.noPassword': 'La app no guarda contraseñas.',
    'login.synced': 'Sesión sincronizada con la nube.',
    'login.connected': 'Cuenta conectada',
    'login.footer': 'Ninguna elección es pequeña cuando la historia está escuchando.',
    'home.brandSub': 'RPG narrativo de anime',
    'home.title': '¿Qué universo vas a explorar?',
    'home.subtitle':
      'Elige un universo y empieza una historia que cambia con tus decisiones.',
    'home.simpleStep1t': 'Entra en la historia',
    'home.simpleStep1s': 'Un protagonista listo, sin crear ficha',
    'home.step1t': 'Elige el universo',
    'home.step1s': 'Cada anime tiene sus poderes e historia',
    'home.step2t': 'Define el modo',
    'home.step2s': 'Simple entra directo en la historia; RPG crea la ficha completa',
    'home.step3t': 'Cambia la historia',
    'home.step3s': 'Tus elecciones cambian el mundo y quedan guardadas',
    'home.available': 'DISPONIBLE',
    'home.enter': 'Entrar al universo',
    'home.soonTitle': 'Nuevos universos muy pronto',
    'home.soonText':
      'La arquitectura ya admite otros animes. Los nuevos universos son contenido, no pantallas nuevas.',
    'home.about': 'Acerca de · Privacidad',
    'home.fan': 'Sin vínculo oficial con los dueños de las obras representadas.',
    'home.version': 'AnimeIA v{version} · proyecto de fan',
    'home.notifications': 'Notificaciones',
    'home.notificationsSub': 'Avisos de la app en este dispositivo',
    'home.noNotifications': 'Nada nuevo por aquí.',
    'home.close': 'Cerrar',
    'home.newChallengeTitle': 'Nuevo desafío semanal',
    'home.newChallengeText':
      'Empezó la semana {semana}. Hay un nuevo inicio compartido disponible.',
    'home.account': 'Cuenta',
    'modo.title': 'Modo de juego',
    'modo.chooseHint':
      'Elige cómo quieres jugar en este universo. Puedes cambiarlo después en Ajustes.',
    'modo.simple': 'Simple',
    'modo.rpg': 'RPG',
    'modo.simpleHint':
      'Entra directo en la historia con un protagonista listo. Sin crear ficha ni elegir atributos.',
    'modo.rpgHint':
      'Creación completa: nombre, estilo de lucha, atributos y poderes de nacimiento.',
    'modo.configHint':
      'El modo Simple es el predeterminado y salta la creación de personaje. El modo RPG abre la creación completa.',
    'modo.activeSimple':
      'Modo Simple: las nuevas aventuras entran directo en la historia.',
    'modo.activeRpg':
      'Modo RPG: las nuevas aventuras abren la creación completa.',
    'modo.newQuick': 'Nueva aventura rápida',
    'modo.newRpg': 'Nueva aventura',
    'modo.nameTitle': '¿Cuál es tu nombre?',
    'modo.nameHint':
      'Elige el nombre del protagonista para empezar directo en el modo Simple.',
    'modo.namePlaceholder': 'Ej.: Rina',
    'modo.nameStart': 'Empezar aventura',
    'modo.nameCancel': 'Cancelar',
    'modo.creating': 'Preparando tu aventura...',
    'modo.error': 'No se pudo iniciar la aventura ahora.',
    'modo.defaultName': 'Protagonista',
    'onboarding.1t': 'Crea tu protagonista',
    'onboarding.1x':
      'En el modo Simple entras directo en la historia con un protagonista listo. En el modo RPG eliges estilo de lucha, atributos y poderes de nacimiento.',
    'onboarding.2t': 'Elige el camino',
    'onboarding.2x':
      'Cada acción y elección cambia el mundo. El narrador describe la escena, pero las reglas, la vida y el estado del mundo los decide el juego.',
    'onboarding.3t': 'Desafío y ranking',
    'onboarding.3x':
      'Cada semana todos empiezan desde el mismo punto. Juega con tu cuenta, comparte momentos y sube en el ranking.',
    'onboarding.next': 'Siguiente',
    'onboarding.start': 'Empezar aventura',
    'onboarding.skip': 'Saltar introducción',
    'ranking.kicker': 'DESAFÍO SEMANAL',
    'ranking.title': 'Ranking',
    'ranking.subtitle': '{semana} · quién llegó más lejos esta semana',
    'ranking.classification': 'Clasificación',
    'ranking.loading': 'Consultando el ranking...',
    'ranking.emptyTitle': 'Nadie puntuó todavía',
    'ranking.emptyText':
      'Juega el desafío semanal con tu cuenta para aparecer aquí. La puntuación se envía en cada turno.',
    'ranking.you': 'TÚ',
    'ranking.level': 'Nivel {nivel}',
    'ranking.turns': 'TURNOS',
    'ranking.yours': 'Tu puntuación',
    'ranking.enter': 'Entrar para puntuar en el ranking',
    'ranking.points': 'PUNTOS',
    'ranking.detail':
      'Nivel {nivel} · {turnos} turnos · bono +{bonus}%',
    'ranking.detailOne':
      'Nivel {nivel} · 1 turno · bono +{bonus}%',
    'ranking.streakTitle': 'Racha de {dias} días',
    'ranking.streakTitleOne': 'Racha de 1 día',
    'ranking.streakEmptyTitle': 'Enciende tu llama',
    'ranking.streakToday': 'Ya jugaste hoy. La llama está encendida.',
    'ranking.streakPending': 'Juega 1 turno hoy para mantener la llama.',
    'ranking.streakEmptyText':
      'Juega 1 turno al día para encender tu llama y ganar hasta +50% en el ranking.',
    'ranking.bonusWeek': '+{bonus}% esta semana',
    'ranking.streakBest': 'Récord: {dias} días',
    'ranking.streakBestOne': 'Récord: 1 día',
    'ranking.yourStanding': 'TU POSICIÓN',
    'ranking.positionLine': 'Estás en el puesto {posicao}',
    'ranking.gapNext':
      'Faltan {pontos} puntos para alcanzar el puesto {posicao}.',
    'ranking.gapTop': 'Faltan {pontos} puntos para entrar en el Top 20.',
    'ranking.leading':
      '¡Lideras el ranking! Vuelve mañana para mantener la llama.',
    'ranking.keepPlaying': 'Sigue jugando el desafío para subir.',
    'ranking.noScore':
      'Juega el desafío de esta semana para entrar en el ranking.',
    'ranking.chip': 'Racha de {dias} días · +{bonus}% en el ranking',
    'ranking.chipOne': 'Racha de 1 día · +{bonus}% en el ranking',
    'ranking.weekBonus':
      'Días activos esta semana: {dias} · bono +{bonus}% en el ranking',
    'ranking.weekBonusNone':
      'Juega 1 turno al día para ganar hasta +50% en el ranking.',
    'combate.title': 'Combate',
    'combate.engine': 'Combate resuelto por las reglas del juego',
    'combate.enemy': 'Enemigo',
    'combate.enemyHealth': 'Vida del enemigo',
    'combate.attack': 'Atacar',
    'combate.defend': 'Defender',
    'combate.flee': 'Huir',
    'combate.turn': 'Turno {turno}',
    'combate.continue': 'Seguir adelante',
    'combate.observe': 'Observar los alrededores',
    'combate.eventVictory': 'El jugador venció a {nome} en combate.',
    'combate.eventFlee': 'El jugador huyó del combate contra {nome}.',
    'combate.eventDefeat': 'El jugador fue derrotado por {nome} en combate.',
    'combate.npcDefeated': 'Fue derrotado por el jugador en combate.',
    'combate.reward':
      'Recompensa de victoria: +{xp} XP y +{moeda} {moedaNome}.',
    'temporada.title': 'Temporada del desafío',
    'temporada.closed': 'Temporada {semana} cerrada',
    'temporada.tierCampeao': 'Campeón de la temporada',
    'temporada.tierPodio': 'Podio de la temporada',
    'temporada.tierTop10': 'Top 10 de la temporada',
    'temporada.tierParticipante': 'Participante de la temporada',
    'temporada.position': 'Posición {posicao} en el ranking',
    'temporada.participated': 'Participaste en el desafío de esta semana.',
    'temporada.prize': '+{xp} XP y +{moeda} {moedaNome}',
    'temporada.claim': 'Reclamar premio',
    'temporada.claimed': 'Premio recibido',
    'temporada.needCharacter':
      'Crea o continúa una aventura para recibir el premio de la temporada.',
    'temporada.claimSuccessTitle': 'Premio de la temporada',
    'temporada.claimSuccess':
      'Recibiste +{xp} XP y +{moeda} {moedaNome}.',
    'temporada.levelUp': '¡Subiste de nivel!',
    'temporada.rules':
      'Al final de cada semana, los participantes reciben XP y {moedaNome} extra; el top 10, el podio y el campeón obtienen bonos mayores.',
    'temporada.error': 'No se pudo reclamar el premio ahora.',
    'sobre.version': 'VERSIÓN {version}',
    'sobre.fanTag': 'PROYECTO DE FAN',
    'sobre.artCredits':
      'Artes de portada: imágenes promocionales oficiales de los animes, © sus respectivos titulares.',
    'sobre.desc':
      'Un RPG narrativo de texto: crea un protagonista original, gana poderes, habilidades y armas, y cambia el mundo turno a turno. El narrador guía la historia, pero las reglas y el estado del mundo los decide el juego.',
    'sobre.privacyTitle': 'Privacidad y datos',
    'sobre.p1':
      'La cuenta es opcional: puedes jugar como invitado guardando solo en este dispositivo.',
    'sobre.p2':
      'Con cuenta, tu correo, nombre, foto de perfil opcional y progreso se guardan en la nube para sincronizar entre instalaciones.',
    'sobre.p3':
      'Los inicios compartidos son públicos: título, contexto, nombre del autor (de la cuenta o del personaje) y apertura.',
    'sobre.p4':
      'El narrador recibe el contexto de la aventura (personaje, mundo y última acción) para escribir la escena.',
    'sobre.p5':
      'La telemetría de embudo permanece en el dispositivo; con la cuenta iniciada, los contadores también se reflejan en tu usuario, sin datos de terceros.',
    'sobre.p6': 'La app muestra anuncios de Google AdMob (banner y un anuncio premiado opcional). El SDK de AdMob puede usar el identificador de publicidad y datos del dispositivo para mostrar y medir anuncios, según tu consentimiento. No se vende nada.',
    'sobre.deletePrefix': 'Puedes eliminar tu cuenta en Ajustes > Cuenta confirmando tu contraseña actual. Si lo prefieres, escribe a',
    'sobre.deleteSuffix': 'Respondemos en hasta 30 días.',
    'sobre.contact': 'Hablar sobre privacidad',
    'sobre.fanTitle': 'Proyecto de fan',
    'sobre.fanText':
      'AnimeIA no tiene vínculo oficial con los dueños de los derechos de las obras representadas. Los personajes, lugares y poderes canónicos pertenecen a sus autores. El contenido original de cada campaña lo crea la aventura.',
    'sobre.rodape': 'AnimeIA v{version} · proyecto de fan',
    'sobre.language': 'Idioma',
    'sobre.langHint':
      'Idioma de la interfaz y de la narración. El narrador escribe en el idioma elegido.',
  },
};

const FRASES = {
  en: {
    'Quem vai zarpar?': 'Who will set sail?',
    'Personagem e campanha ficam salvos apenas neste dispositivo.':
      'Character and campaign are saved on this device only.',
    'Nome do personagem': 'Character name',
    'PASSO 1 · IDENTIDADE': 'STEP 1 · IDENTITY',
    'PASSO 2 · JORNADA': 'STEP 2 · JOURNEY',
    'PASSO 3 · COMBATE': 'STEP 3 · COMBAT',
    'PASSO 4 · ATRIBUTOS': 'STEP 4 · ATTRIBUTES',
    'PASSO 5 · DESTINO': 'STEP 5 · DESTINY',
    'Modo da história': 'Story mode',
    'História normal': 'Normal story',
    'Objetivo personalizado': 'Custom objective',
    'A história termina quando esse objetivo for realmente cumprido.':
      'The story ends when this objective is truly achieved.',
    'Estilo de luta': 'Fighting style',
    Atributos: 'Attributes',
    'Poderes de nascimento': 'Birth powers',
    'Poderes do início': 'Starting powers',
    'Vida inicial:': 'Starting health:',
    'Cada ponto em Resistência aumenta a vida; os demais atributos mudam testes e combate.':
      'Each point in Endurance raises health; other attributes change checks and combat.',
    '🎲 Sortear personagem completo': '🎲 Roll a full character',
    'Criar personagem': 'Create character',
    'Salvando personagem...': 'Saving character...',
    'Ajuste antes de zarpar:': 'Adjust before setting sail:',
    '🎲 Rolar outro': '🎲 Roll again',
    'Ajuste os atributos e role o destino para ver os poderes de nascimento.':
      'Adjust attributes and roll your destiny to see your birth powers.',
    'Compartilhar': 'Share',
    'Fazer outra coisa…': 'Do something else…',
    'Ação livre': 'Free action',
    Enviar: 'Send',
    Fechar: 'Close',
    'Tentar novamente': 'Try again',
    'Nenhum item': 'No items',
    'Nenhum item no inventário.': 'No items in inventory.',
    'O narrador está tecendo a próxima cena...':
      'The narrator is weaving the next scene...',
    Poderes: 'Powers',
    Recompensa: 'Bounty',
    Inventário: 'Inventory',
    'Diário de bordo': 'Logbook',
    Moedas: 'Coins',
    Experiência: 'Experience',
    'Turnos narrados': 'Narrated turns',
    'Missões concluídas': 'Completed missions',
    Usar: 'Use',
    Nenhuma: 'None',
    Nenhum: 'None',
    'Nenhuma arma equipada.': 'No weapon equipped.',
    'PONTOS DE VIDA': 'HEALTH POINTS',
    'História completa': 'Full story',
    Abertura: 'Opening',
    'Sua jornada': 'Your journey',
    Capítulos: 'Chapters',
    'Eventos do mundo': 'World events',
    'Memórias dos personagens': 'Character memories',
    'Nenhum turno registrado ainda.': 'No turns recorded yet.',
    'Nenhum evento registrado ainda.': 'No events recorded yet.',
    'Nenhuma memória registrada sobre o jogador.':
      'No memories about the player recorded yet.',
    'Inícios compartilhados': 'Shared starts',
    COMUNIDADE: 'COMMUNITY',
    'Publicar o início da minha história': 'Publish my story start',
    'Inícios disponíveis': 'Available starts',
    'Começar deste início': 'Start from this beginning',
    'Denunciar conteúdo': 'Report content',
    'Denunciar início': 'Report start',
    'Enviar denúncia': 'Send report',
    Cancelar: 'Cancel',
    'Publicando início...': 'Publishing start...',
    'Nenhum início publicado ainda. Publique o seu para abrir o caminho.':
      'No shared starts yet. Publish yours to open the path.',
    MODERAÇÃO: 'MODERATION',
    'Carregando inícios...': 'Loading starts...',
    'Enviando denúncia...': 'Sending report...',
    'Missões': 'Missions',
    'Missões da campanha': 'Campaign missions',
    Voltar: 'Back',
    Sair: 'Exit',
    'NOVO NAVEGANTE': 'NEW NAVIGATOR',
    'DESAFIO DA SEMANA': 'WEEKLY CHALLENGE',
    'INÍCIO COMPARTILHADO': 'SHARED START',
    'VIDA INICIAL': 'STARTING HEALTH',
    'DIÁRIO DE BORDO': 'LOGBOOK',
    EPÍLOGO: 'EPILOGUE',
    'EPÍLOGO PENDENTE': 'PENDING EPILOGUE',
    'FIM DA JORNADA': 'END OF THE JOURNEY',
    'Objetivo concluído': 'Objective completed',
    'Objetivo concluído. A história continua.':
      'Objective completed. The story continues.',
    'Objetivo da jornada': 'Journey objective',
    'Último marco': 'Latest milestone',
    'Concluído': 'Completed',
    VITÓRIA: 'VICTORY',
    'INVENTÁRIO': 'INVENTORY',
    CONCLUÍDA: 'COMPLETED',
    VOCÊ: 'YOU',
    'Ficha indisponível': 'Sheet unavailable',
    'Personagem não carregado.': 'Character not loaded.',
    'Consultando a ficha...': 'Loading character sheet...',
    Item: 'Item',
    'Item usado': 'Item used',
    'Mochila vazia. Toda aventura começa assim.':
      'Empty backpack. Every adventure starts like this.',
    'A abertura desta aventura ainda não foi registrada.':
      'The opening of this adventure has not been recorded yet.',
    'A jornada chegou ao fim.': 'The journey has come to an end.',
    'A campanha ainda não está pronta.': 'The campaign is not ready yet.',
    'A jornada deste personagem terminou. A história continua.':
      "This character's journey has ended. The story continues.",
    'Abra uma campanha para publicar o início dela.':
      'Open a campaign to publish its start.',
    'Abrindo o diário de bordo...': 'Opening the logbook...',
    'Abrindo o diário de missões...': 'Opening the mission log...',
    'Abrindo o histórico da aventura...':
      'Opening the adventure history...',
    'Abrir ›': 'Open ›',
    'Abrir inventário completo': 'Open full inventory',
    'Ajuste os atributos antes de rolar o destino.':
      'Adjust attributes before rolling destiny.',
    'Alto-mar': 'Open sea',
    'Arma inicial': 'Starting weapon',
    'As missões são registradas pelo universo e persistidas com a campanha.':
      'Missions are recorded by the universe and saved with the campaign.',
    'Baixe o AnimeIA e comece sua própria história.':
      'Download AnimeIA and start your own story.',
    'Campanha não carregada.': 'Campaign not loaded.',
    'Começar nova história': 'Start new story',
    'Conta e sincronização': 'Account & sync',
    'Conteúdo compartilhado': 'Shared content',
    'Conteúdo impróprio': 'Inappropriate content',
    'Continuar aventura': 'Continue adventure',
    'Continue uma aventura salva ou comece uma nova neste universo.':
      'Continue a saved adventure or start a new one in this universe.',
    'Crie sua própria história no AnimeIA.':
      'Create your own story in AnimeIA.',
    'Dados pessoais expostos': 'Exposed personal data',
    'Denúncia enviada para revisão. O início foi ocultado para você.':
      'Report sent for review. The start was hidden from you.',
    'Denúncia registrada neste dispositivo. O início foi ocultado para você. Entre na conta para denúncias remotas (5 contas diferentes removem o início para todos).':
      'Report recorded on this device. The start was hidden from you. Sign in for remote reports (5 different accounts remove the start for everyone).',
    'Denúncia registrada. O início atingiu 5 denúncias e foi removido automaticamente.':
      'Report recorded. The start reached 5 reports and was removed automatically.',
    'Desafio da semana': 'Weekly challenge',
    'Detalhe (opcional)': 'Detail (optional)',
    'Discurso de ódio': 'Hate speech',
    'Distribua apenas os pontos disponíveis entre os atributos.':
      'Distribute only the available points among attributes.',
    'Em alto-mar': 'At sea',
    'Entre ou crie uma conta para sincronizar suas aventuras.':
      'Sign in or create an account to sync your adventures.',
    'Escreva ou escolha um objetivo para a história criativa.':
      'Write or choose an objective for the creative story.',
    'Estilo desconhecido': 'Unknown style',
    Excluir: 'Delete',
    'Excluir aventura': 'Delete adventure',
    'Fechar inventário': 'Close inventory',
    Fim: 'End',
    'Histórico indisponível': 'History unavailable',
    'Início publicado para todos os jogadores.':
      'Start published for all players.',
    'Início salvo neste dispositivo. Para compartilhar com todos, entre na conta e habilite o Firestore.':
      'Start saved on this device. To share with everyone, sign in and enable Firestore.',
    'Jogar o desafio': 'Play the challenge',
    Login: 'Sign in',
    'Marcar como concluída': 'Mark as completed',
    'Meu momento no AnimeIA': 'My moment in AnimeIA',
    'Missão concluída!': 'Mission completed!',
    'Missões indisponíveis': 'Missions unavailable',
    'Mostrar mais turnos': 'Show more turns',
    'Não foi possível abrir a história': 'Could not open the story',
    'Não foi possível começar outra história':
      'Could not start another story',
    'Não foi possível excluir a aventura.': 'Could not delete the adventure.',
    'Não foi possível excluir a conta.': 'Could not delete the account.',
    'Não foi possível iniciar uma nova história.':
      'Could not start a new story.',
    'Não foi possível ler os personagens salvos.':
      'Could not read saved characters.',
    'Não foi possível publicar este início agora.':
      'Could not publish this start right now.',
    'Não foi possível registrar a denúncia agora.':
      'Could not record the report right now.',
    'Não foi possível salvar o personagem neste dispositivo.':
      'Could not save the character on this device.',
    Navegante: 'Navigator',
    'Nenhuma aventura ainda': 'No adventures yet',
    'Nenhuma missão': 'No missions',
    'Nenhuma missão anotada no seu diário de bordo.':
      'No missions recorded in your logbook.',
    'O que você faz?': 'What do you do?',
    'Os dados da aventura anterior não puderam ser removidos. Tente novamente.':
      'The previous adventure data could not be removed. Try again.',
    Outro: 'Other',
    'Preparando nova história...': 'Preparing new story...',
    'Procurando no diário de bordo...': 'Searching the logbook...',
    Prólogo: 'Prologue',
    Ranking: 'Ranking',
    'Reabrir missão': 'Reopen mission',
    'Rolar outro destino': 'Roll another destiny',
    'Sem fruta': 'No Fruit',
    Sobre: 'About',
    'Sobre e privacidade': 'About & privacy',
    'Spam ou golpe': 'Spam or scam',
    'Suas aventuras': 'Your adventures',
    'Suas escolhas mudam a maré.': 'Your choices change the tide.',
    'Sugestões:': 'Suggestions:',
    'Todos começam do mesmo ponto nesta semana. O seu personagem e as suas escolhas fazem a diferença.':
      'Everyone starts from the same point this week. Your character and choices make the difference.',
    'Toque no campo acima para ver sugestões de objetivo.':
      'Tap the field above to see objective suggestions.',
    'Última jornada': 'Last journey',
    'Um começo para todos': 'A start for everyone',
    'Universo não encontrado': 'Universe not found',
    'Ver todos ›': 'See all ›',
    'Você começa do mesmo ponto que outra pessoa; apenas o seu personagem é novo.':
      'You start from the same point as anyone else; only your character is new.',
    'Você já havia denunciado este início. Ele foi ocultado para você.':
      'You had already reported this start. It was hidden from you.',
    'Voltar ao universo': 'Back to universe',
    'Descreva sua ação...': 'Describe your action...',
    'Domínio:': 'Mastery:',
    '· evolui com o uso na história.': '· grows with use in the story.',
    'Recompensa:': 'Reward:',
    'Escolhas oferecidas:': 'Choices offered:',
    'Notificações': 'Notifications',
    Universo: 'Universe',
    Jogo: 'Game',
    '· personagem salvo localmente': '· character saved locally',
    '/30 caracteres': '/30 characters',
    '/300 caracteres': '/300 characters',
    '🎒 ITENS (': '🎒 ITEMS (',
    '🔈 Narração por voz indisponível neste aparelho (motor de voz do Android não encontrado).':
      '🔈 Voice narration is unavailable on this device (no Android speech engine found).',
    'Comece do mesmo ponto que outra pessoa. O início, o local, o vínculo e o problema são iguais; o personagem é seu.':
      'Start from the same point as someone else. The opening, place, bond and problem are the same; the character is yours.',
    'Escolha o motivo. O início some da sua lista e a denúncia é registrada para revisão.':
      'Choose the reason. The start disappears from your list and the report is recorded for review.',
    item: 'item',
    itens: 'items',
    'Itens de': 'Items of',
    'Local:': 'Location:',
    'O primeiro passo é escolher um nome. A história começa no cânone e muda conforme suas ações e escolhas.':
      'The first step is choosing a name. The story starts in canon and changes with your actions and choices.',
    'O que ficou pendente no porto, o que o mar cobrou e o que ainda espera uma resposta.':
      'What was left pending at the harbor, what the sea demanded and what still awaits an answer.',
    'Objetivo:': 'Objective:',
    'Primeiras escolhas:': 'First choices:',
    'Todos começam do mesmo ponto nesta semana. Compare sua história com a de outros jogadores.':
      'Everyone starts from the same point this week. Compare your story with other players.',
    NARRADOR: 'NARRATOR',
    'está esperando': 'is waiting',
    'não lidas': 'unread',
    'de': 'of',
    por: 'by',
    'Quem vai entrar na história?': 'Who will enter the story?',
    'Você é alguém que acaba de entrar neste mundo. A história parte do universo escolhido e muda conforme suas ações e escolhas.':
      'You are someone who has just entered this world. The story starts from the chosen universe and changes with your actions and choices.',
    'Poderes são opcionais: você pode nascer sem nenhum e conquistá-los durante a história. Cada universo tem suas próprias regras de poder.':
      'Powers are optional: you may be born with none and earn them during the story. Each universe has its own power rules.',
    'Ex.: Rina': 'E.g.: Rina',
    'Ex.: Conhecer o lendário herói': 'E.g.: Meet the legendary hero',
    Fruta: 'Fruit',
    Poder: 'Power',
    Habilidade: 'Skill',
    Energia: 'Energy',
    Arma: 'Weapon',
    Armas: 'Weapons',
    moedas: 'coins',
    grupo: 'group',
    Protagonista: 'Protagonist',
    'Inimigo sem nome': 'Nameless enemy',
    nenhuma: 'none',
    Turno: 'Turn',
    'Itens de cura': 'Healing items',
    'Editar personagem': 'Edit character',
    'Salvar alterações': 'Save changes',
    'Salvando...': 'Saving...',
    'Personagem atualizado': 'Character updated',
    'As alterações foram salvas.': 'Changes were saved.',
    'Não foi possível salvar': 'Could not save',
    'Pontos disponíveis': 'Available points',
    'Revise os dados e tente novamente.':
      'Review the data and try again.',
    'Mudar o estilo de luta não troca os itens do inventário. A vida máxima é recalculada pelos atributos.':
      'Changing the fighting style does not swap inventory items. Maximum health is recalculated from attributes.',
    'Crie sua história no AnimeIA': 'Create your own story in AnimeIA',
    'Compartilhar imagem 9:16': 'Share 9:16 image',
    'Compartilhar texto': 'Share text',
    'Gerando imagem...': 'Generating image...',
    'Não foi possível gerar a imagem': 'Could not generate the image',
    'Compartilhando o momento em texto.': 'Sharing the moment as text.',
  },
  es: {
    'Quem vai zarpar?': '¿Quién va a zarpar?',
    'Personagem e campanha ficam salvos apenas neste dispositivo.':
      'El personaje y la campaña se guardan solo en este dispositivo.',
    'Nome do personagem': 'Nombre del personaje',
    'PASSO 1 · IDENTIDADE': 'PASO 1 · IDENTIDAD',
    'PASSO 2 · JORNADA': 'PASO 2 · TRAVESÍA',
    'PASSO 3 · COMBATE': 'PASO 3 · COMBATE',
    'PASSO 4 · ATRIBUTOS': 'PASO 4 · ATRIBUTOS',
    'PASSO 5 · DESTINO': 'PASO 5 · DESTINO',
    'Modo da história': 'Modo de historia',
    'História normal': 'Historia normal',
    'Objetivo personalizado': 'Objetivo personalizado',
    'A história termina quando esse objetivo for realmente cumprido.':
      'La historia termina cuando este objetivo se cumple de verdad.',
    'Estilo de luta': 'Estilo de lucha',
    Atributos: 'Atributos',
    'Poderes de nascimento': 'Poderes de nacimiento',
    'Poderes do início': 'Poderes del inicio',
    'Vida inicial:': 'Vida inicial:',
    'Cada ponto em Resistência aumenta a vida; os demais atributos mudam testes e combate.':
      'Cada punto en Resistencia aumenta la vida; los demás atributos cambian pruebas y combate.',
    '🎲 Sortear personagem completo': '🎲 Sortear personaje completo',
    'Criar personagem': 'Crear personaje',
    'Salvando personagem...': 'Guardando personaje...',
    'Ajuste antes de zarpar:': 'Ajusta antes de zarpar:',
    '🎲 Rolar outro': '🎲 Tirar otro',
    'Ajuste os atributos e role o destino para ver os poderes de nascimento.':
      'Ajusta los atributos y tira el destino para ver los poderes de nacimiento.',
    'Compartilhar': 'Compartir',
    'Fazer outra coisa…': 'Hacer otra cosa…',
    'Ação livre': 'Acción libre',
    Enviar: 'Enviar',
    Fechar: 'Cerrar',
    'Tentar novamente': 'Intentar de nuevo',
    'Nenhum item': 'Ningún objeto',
    'Nenhum item no inventário.': 'Ningún objeto en el inventario.',
    'O narrador está tecendo a próxima cena...':
      'El narrador está tejiendo la próxima escena...',
    Poderes: 'Poderes',
    Recompensa: 'Recompensa',
    Inventário: 'Inventario',
    'Diário de bordo': 'Diario de abordo',
    Moedas: 'Monedas',
    Experiência: 'Experiencia',
    'Turnos narrados': 'Turnos narrados',
    'Missões concluídas': 'Misiones completadas',
    Usar: 'Usar',
    Nenhuma: 'Ninguna',
    Nenhum: 'Ninguno',
    'Nenhuma arma equipada.': 'Ninguna arma equipada.',
    'PONTOS DE VIDA': 'PUNTOS DE VIDA',
    'História completa': 'Historia completa',
    Abertura: 'Apertura',
    'Sua jornada': 'Tu viaje',
    Capítulos: 'Capítulos',
    'Eventos do mundo': 'Eventos del mundo',
    'Memórias dos personagens': 'Memorias de los personajes',
    'Nenhum turno registrado ainda.': 'Ningún turno registrado todavía.',
    'Nenhum evento registrado ainda.': 'Ningún evento registrado todavía.',
    'Nenhuma memória registrada sobre o jogador.':
      'Ninguna memoria registrada sobre el jugador.',
    'Inícios compartilhados': 'Inicios compartidos',
    COMUNIDADE: 'COMUNIDAD',
    'Publicar o início da minha história': 'Publicar el inicio de mi historia',
    'Inícios disponíveis': 'Inicios disponibles',
    'Começar deste início': 'Empezar desde este inicio',
    'Denunciar conteúdo': 'Denunciar contenido',
    'Denunciar início': 'Denunciar inicio',
    'Enviar denúncia': 'Enviar denuncia',
    Cancelar: 'Cancelar',
    'Publicando início...': 'Publicando inicio...',
    'Nenhum início publicado ainda. Publique o seu para abrir o caminho.':
      'Ningún inicio publicado todavía. Publica el tuyo para abrir el camino.',
    MODERAÇÃO: 'MODERACIÓN',
    'Carregando inícios...': 'Cargando inicios...',
    'Enviando denúncia...': 'Enviando denuncia...',
    'Missões': 'Misiones',
    'Missões da campanha': 'Misiones de la campaña',
    Voltar: 'Volver',
    Sair: 'Salir',
    'NOVO NAVEGANTE': 'NUEVO NAVEGANTE',
    'DESAFIO DA SEMANA': 'DESAFÍO DE LA SEMANA',
    'INÍCIO COMPARTILHADO': 'INICIO COMPARTIDO',
    'VIDA INICIAL': 'VIDA INICIAL',
    'DIÁRIO DE BORDO': 'DIARIO DE ABORDO',
    EPÍLOGO: 'EPÍLOGO',
    'EPÍLOGO PENDENTE': 'EPÍLOGO PENDIENTE',
    'FIM DA JORNADA': 'FIN DEL VIAJE',
    'Objetivo concluído': 'Objetivo cumplido',
    'Objetivo concluído. A história continua.':
      'Objetivo cumplido. La historia continúa.',
    'Objetivo da jornada': 'Objetivo del viaje',
    'Último marco': 'Último hito',
    'Concluído': 'Cumplido',
    VITÓRIA: 'VICTORIA',
    'INVENTÁRIO': 'INVENTARIO',
    CONCLUÍDA: 'COMPLETADA',
    VOCÊ: 'TÚ',
    'Ficha indisponível': 'Ficha no disponible',
    'Personagem não carregado.': 'Personaje no cargado.',
    'Consultando a ficha...': 'Cargando la ficha...',
    Item: 'Objeto',
    'Item usado': 'Objeto usado',
    'Mochila vazia. Toda aventura começa assim.':
      'Mochila vacía. Toda aventura empieza así.',
    'A abertura desta aventura ainda não foi registrada.':
      'La apertura de esta aventura aún no se ha registrado.',
    'A jornada chegou ao fim.': 'El viaje ha llegado a su fin.',
    'A campanha ainda não está pronta.': 'La campaña aún no está lista.',
    'A jornada deste personagem terminou. A história continua.':
      'El viaje de este personaje terminó. La historia continúa.',
    'Abra uma campanha para publicar o início dela.':
      'Abre una campaña para publicar su inicio.',
    'Abrindo o diário de bordo...': 'Abriendo el diario de abordo...',
    'Abrindo o diário de missões...': 'Abriendo el diario de misiones...',
    'Abrindo o histórico da aventura...':
      'Abriendo el historial de la aventura...',
    'Abrir ›': 'Abrir ›',
    'Abrir inventário completo': 'Abrir inventario completo',
    'Ajuste os atributos antes de rolar o destino.':
      'Ajusta los atributos antes de tirar el destino.',
    'Alto-mar': 'Alta mar',
    'Arma inicial': 'Arma inicial',
    'As missões são registradas pelo universo e persistidas com a campanha.':
      'Las misiones las registra el universo y se guardan con la campaña.',
    'Baixe o AnimeIA e comece sua própria história.':
      'Descarga AnimeIA y empieza tu propia historia.',
    'Campanha não carregada.': 'Campaña no cargada.',
    'Começar nova história': 'Empezar nueva historia',
    'Conta e sincronização': 'Cuenta y sincronización',
    'Conteúdo compartilhado': 'Contenido compartido',
    'Conteúdo impróprio': 'Contenido inapropiado',
    'Continuar aventura': 'Continuar aventura',
    'Continue uma aventura salva ou comece uma nova neste universo.':
      'Continúa una aventura guardada o empieza una nueva en este universo.',
    'Crie sua própria história no AnimeIA.':
      'Crea tu propia historia en AnimeIA.',
    'Dados pessoais expostos': 'Datos personales expuestos',
    'Denúncia enviada para revisão. O início foi ocultado para você.':
      'Denuncia enviada para revisión. El inicio se ocultó para ti.',
    'Denúncia registrada neste dispositivo. O início foi ocultado para você. Entre na conta para denúncias remotas (5 contas diferentes removem o início para todos).':
      'Denuncia registrada en este dispositivo. El inicio se ocultó para ti. Inicia sesión para denuncias remotas (5 cuentas distintas eliminan el inicio para todos).',
    'Denúncia registrada. O início atingiu 5 denúncias e foi removido automaticamente.':
      'Denuncia registrada. El inicio alcanzó 5 denuncias y se eliminó automáticamente.',
    'Desafio da semana': 'Desafío de la semana',
    'Detalhe (opcional)': 'Detalle (opcional)',
    'Discurso de ódio': 'Discurso de odio',
    'Distribua apenas os pontos disponíveis entre os atributos.':
      'Distribuye solo los puntos disponibles entre los atributos.',
    'Em alto-mar': 'En alta mar',
    'Entre ou crie uma conta para sincronizar suas aventuras.':
      'Inicia sesión o crea una cuenta para sincronizar tus aventuras.',
    'Escreva ou escolha um objetivo para a história criativa.':
      'Escribe o elige un objetivo para la historia creativa.',
    'Estilo desconhecido': 'Estilo desconocido',
    Excluir: 'Eliminar',
    'Excluir aventura': 'Eliminar aventura',
    'Fechar inventário': 'Cerrar inventario',
    Fim: 'Fin',
    'Histórico indisponível': 'Historial no disponible',
    'Início publicado para todos os jogadores.':
      'Inicio publicado para todos los jugadores.',
    'Início salvo neste dispositivo. Para compartilhar com todos, entre na conta e habilite o Firestore.':
      'Inicio guardado en este dispositivo. Para compartir con todos, inicia sesión y activa Firestore.',
    'Jogar o desafio': 'Jugar el desafío',
    Login: 'Iniciar sesión',
    'Marcar como concluída': 'Marcar como completada',
    'Meu momento no AnimeIA': 'Mi momento en AnimeIA',
    'Missão concluída!': '¡Misión completada!',
    'Missões indisponíveis': 'Misiones no disponibles',
    'Mostrar mais turnos': 'Mostrar más turnos',
    'Não foi possível abrir a história': 'No se pudo abrir la historia',
    'Não foi possível começar outra história':
      'No se pudo empezar otra historia',
    'Não foi possível excluir a aventura.': 'No se pudo eliminar la aventura.',
    'Não foi possível excluir a conta.': 'No se pudo eliminar la cuenta.',
    'Não foi possível iniciar uma nova história.':
      'No se pudo iniciar una nueva historia.',
    'Não foi possível ler os personagens salvos.':
      'No se pudieron leer los personajes guardados.',
    'Não foi possível publicar este início agora.':
      'No se pudo publicar este inicio ahora.',
    'Não foi possível registrar a denúncia agora.':
      'No se pudo registrar la denuncia ahora.',
    'Não foi possível salvar o personagem neste dispositivo.':
      'No se pudo guardar el personaje en este dispositivo.',
    Navegante: 'Navegante',
    'Nenhuma aventura ainda': 'Ninguna aventura todavía',
    'Nenhuma missão': 'Ninguna misión',
    'Nenhuma missão anotada no seu diário de bordo.':
      'Ninguna misión anotada en tu diario de abordo.',
    'O que você faz?': '¿Qué haces?',
    'Os dados da aventura anterior não puderam ser removidos. Tente novamente.':
      'No se pudieron eliminar los datos de la aventura anterior. Inténtalo de nuevo.',
    Outro: 'Otro',
    'Preparando nova história...': 'Preparando nueva historia...',
    'Procurando no diário de bordo...': 'Buscando en el diario de abordo...',
    Prólogo: 'Prólogo',
    Ranking: 'Ranking',
    'Reabrir missão': 'Reabrir misión',
    'Rolar outro destino': 'Tirar otro destino',
    'Sem fruta': 'Sin fruta',
    Sobre: 'Acerca de',
    'Sobre e privacidade': 'Acerca de y privacidad',
    'Spam ou golpe': 'Spam o estafa',
    'Suas aventuras': 'Tus aventuras',
    'Suas escolhas mudam a maré.': 'Tus elecciones cambian la marea.',
    'Sugestões:': 'Sugerencias:',
    'Todos começam do mesmo ponto nesta semana. O seu personagem e as suas escolhas fazem a diferença.':
      'Todos empiezan desde el mismo punto esta semana. Tu personaje y tus elecciones marcan la diferencia.',
    'Toque no campo acima para ver sugestões de objetivo.':
      'Toca el campo de arriba para ver sugerencias de objetivo.',
    'Última jornada': 'Último viaje',
    'Um começo para todos': 'Un comienzo para todos',
    'Universo não encontrado': 'Universo no encontrado',
    'Ver todos ›': 'Ver todos ›',
    'Você começa do mesmo ponto que outra pessoa; apenas o seu personagem é novo.':
      'Empiezas desde el mismo punto que otra persona; solo tu personaje es nuevo.',
    'Você já havia denunciado este início. Ele foi ocultado para você.':
      'Ya habías denunciado este inicio. Se ocultó para ti.',
    'Voltar ao universo': 'Volver al universo',
    'Descreva sua ação...': 'Describe tu acción...',
    'Domínio:': 'Maestría:',
    '· evolui com o uso na história.': '· crece con el uso en la historia.',
    'Recompensa:': 'Recompensa:',
    'Escolhas oferecidas:': 'Opciones ofrecidas:',
    'Notificações': 'Notificaciones',
    Universo: 'Universo',
    Jogo: 'Juego',
    '· personagem salvo localmente': '· personaje guardado localmente',
    '/30 caracteres': '/30 caracteres',
    '/300 caracteres': '/300 caracteres',
    '🎒 ITENS (': '🎒 OBJETOS (',
    '🔈 Narração por voz indisponível neste aparelho (motor de voz do Android não encontrado).':
      '🔈 Narración por voz no disponible en este dispositivo (no se encontró motor de voz de Android).',
    'Comece do mesmo ponto que outra pessoa. O início, o local, o vínculo e o problema são iguais; o personagem é seu.':
      'Empieza desde el mismo punto que otra persona. El inicio, el lugar, el vínculo y el problema son iguales; el personaje es tuyo.',
    'Escolha o motivo. O início some da sua lista e a denúncia é registrada para revisão.':
      'Elige el motivo. El inicio desaparece de tu lista y la denuncia se registra para revisión.',
    item: 'objeto',
    itens: 'objetos',
    'Itens de': 'Objetos de',
    'Local:': 'Lugar:',
    'O primeiro passo é escolher um nome. A história começa no cânone e muda conforme suas ações e escolhas.':
      'El primer paso es elegir un nombre. La historia empieza en el canon y cambia según tus acciones y elecciones.',
    'O que ficou pendente no porto, o que o mar cobrou e o que ainda espera uma resposta.':
      'Lo que quedó pendiente en el puerto, lo que el mar cobró y lo que aún espera una respuesta.',
    'Objetivo:': 'Objetivo:',
    'Primeiras escolhas:': 'Primeras elecciones:',
    'Todos começam do mesmo ponto nesta semana. Compare sua história com a de outros jogadores.':
      'Todos empiezan desde el mismo punto esta semana. Compara tu historia con la de otros jugadores.',
    NARRADOR: 'NARRADOR',
    'está esperando': 'está esperando',
    'não lidas': 'sin leer',
    'de': 'de',
    por: 'por',
    'Quem vai entrar na história?': '¿Quién entrará en la historia?',
    'Você é alguém que acaba de entrar neste mundo. A história parte do universo escolhido e muda conforme suas ações e escolhas.':
      'Eres alguien que acaba de entrar en este mundo. La historia parte del universo elegido y cambia según tus acciones y elecciones.',
    'Poderes são opcionais: você pode nascer sem nenhum e conquistá-los durante a história. Cada universo tem suas próprias regras de poder.':
      'Los poderes son opcionales: puedes nacer sin ninguno y conseguirlos durante la historia. Cada universo tiene sus propias reglas de poder.',
    'Ex.: Rina': 'Ej.: Rina',
    'Ex.: Conhecer o lendário herói': 'Ej.: Conocer al héroe legendario',
    Fruta: 'Fruta',
    Poder: 'Poder',
    Habilidade: 'Habilidad',
    Energia: 'Energía',
    Arma: 'Arma',
    Armas: 'Armas',
    moedas: 'monedas',
    grupo: 'grupo',
    Protagonista: 'Protagonista',
    'Inimigo sem nome': 'Enemigo sin nombre',
    nenhuma: 'ninguna',
    Turno: 'Turno',
    'Itens de cura': 'Objetos de cura',
    'Editar personagem': 'Editar personaje',
    'Salvar alterações': 'Guardar cambios',
    'Salvando...': 'Guardando...',
    'Personagem atualizado': 'Personaje actualizado',
    'As alterações foram salvas.': 'Los cambios se guardaron.',
    'Não foi possível salvar': 'No se pudo guardar',
    'Pontos disponíveis': 'Puntos disponibles',
    'Revise os dados e tente novamente.':
      'Revisa los datos e inténtalo de nuevo.',
    'Mudar o estilo de luta não troca os itens do inventário. A vida máxima é recalculada pelos atributos.':
      'Cambiar el estilo de lucha no cambia los objetos del inventario. La vida máxima se recalcula por los atributos.',
    'Crie sua história no AnimeIA': 'Crea tu propia historia en AnimeIA',
    'Compartilhar imagem 9:16': 'Compartir imagen 9:16',
    'Compartilhar texto': 'Compartir texto',
    'Gerando imagem...': 'Generando imagen...',
    'Não foi possível gerar a imagem': 'No se pudo generar la imagen',
    'Compartilhando o momento em texto.': 'Compartiendo el momento en texto.',
  },
};

const REGRAS_DINAMICAS = {
  en: [
    [
      /^Último turno (.+?)\. Toque para continuar de onde parou\.(.*)$/,
      (m, turno, cauda) => {
        const extra = cauda.trim()
          ? ` ${traduzirLivre('en', cauda.trim())}`
          : '';
        return `Last turn ${traduzirLivre('en', turno)}. Tap to continue where you left off.${extra}`;
      },
    ],
    [
      /^(.+) bloqueia o caminho\. O combate começou\.$/,
      '$1 blocks the way. The fight begins.',
    ],
    [
      /^(.+) ataca e erra por pouco \((\d+) contra (\d+)\)\.$/,
      '$1 attacks and barely misses ($2 vs $3).',
    ],
    [/^(.+) acerta um golpe de (\d+) de dano\.$/, '$1 lands a hit for $2 damage.'],
    [
      /^(.+) acerta um golpe brutal, mas voc\u00ea resiste por um fio e fica com 1 de vida\.$/,
      '$1 lands a brutal blow, but you hold on by a thread and stay at 1 health.',
    ],
    [
      /^Voc\u00ea aproveita a guarda para recuperar o f\u00f4lego \(\+1 de vida\)\.$/,
      'You use the guard to catch your breath (+1 health).',
    ],
    [
      /^O ritmo estava parado; o narrador conduziu a cena a um novo rumo\.$/,
      'The pace had stalled; the narrator steered the scene in a new direction.',
    ],
    [
      /^Você encontra uma abertura e escapa \((\d+) contra (\d+)\)\.$/,
      'You find an opening and escape ($1 vs $2).',
    ],
    [
      /^Você conseguiu fugir do combate\.$/,
      'You managed to flee the fight.',
    ],
    [
      /^A fuga falha \((\d+) contra (\d+)\) e o inimigo avança\.$/,
      'The escape fails ($1 vs $2) and the enemy advances.',
    ],
    [
      /^Seu ataque acerta \((\d+) contra (\d+)\) e causa (\d+) de dano\.$/,
      'Your attack hits ($1 vs $2) and deals $3 damage.',
    ],
    [
      /^Seu ataque passa de raspão \((\d+) contra (\d+)\)\.$/,
      'Your attack glances off ($1 vs $2).',
    ],
    [/^(.+) cai\. A vitória é sua\.$/, '$1 falls. Victory is yours.'],
    [
      /^A maré escurece\. Você perdeu o combate\.$/,
      'The tide darkens. You lost the fight.',
    ],
    [/^O combate já terminou\.$/, 'The fight is already over.'],
    [/^SEMANA (.+)$/, 'WEEK $1'],
    [
      /^(.+) em (.+)\. Todos começam do mesmo ponto nesta semana; o que muda é o seu personagem e as suas escolhas\.$/,
      (m, situacao, local) =>
        `${traduzirLivre('en', situacao)} in ${local}. Everyone starts from the same point this week; what changes is your character and your choices.`,
    ],
    [/^Tecendo o prólogo\.\.\. (\d+)s(.*)$/, 'Weaving the prologue... $1s$2'],
    [/^TURNO (\d+)$/, 'TURN $1'],
    [/^CAPÍTULO (\d+)$/, 'CHAPTER $1'],
    [/^TURNOS (\d+)[–-](\d+)$/, 'TURNS $1–$2'],
    [/^NÍVEL (\d+)$/, 'LEVEL $1'],
    [
      /^Nível (\d+) · faltam (\d+) XP para o próximo nível$/,
      'Level $1 · $2 XP to next level',
    ],
    [
      /^Domínio: (\d+)% · evolui com o uso na história\.$/,
      'Mastery: $1% · grows with use in the story.',
    ],
    [/^(\d+) MISSÕES$/, '$1 MISSIONS'],
    [/^Mostrando (\d+) de (\d+) turnos$/, 'Showing $1 of $2 turns'],
    [/^Escolhas oferecidas: (.*)$/, 'Choices offered: $1'],
    [/^Você recuperou (\d+) de vida\.$/, 'You recovered $1 health.'],
    [
      /^Recompensa: (.+)\. Você subiu de nível!$/,
      (m, p) => `Reward: ${p.replace(/ e /g, ' and ')}. You leveled up!`,
    ],
    [
      /^Recompensa: (.+)\.$/,
      (m, p) => `Reward: ${p.replace(/ e /g, ' and ')}.`,
    ],
    [/^Usar (.+)$/, 'Use $1'],
    [/^Denunciar (.+)$/, 'Report $1'],
    [/^Aumentar (.+)$/, (m, n) => `Increase ${traduzirLivre('en', n)}`],
    [/^Diminuir (.+)$/, (m, n) => `Decrease ${traduzirLivre('en', n)}`],
    [/^há (\d+) dias?$/, (m, d) => `${d} day${Number(d) > 1 ? 's' : ''} ago`],
    [
      /^Apagar "(.+)" e o mundo desta aventura\?$/,
      'Delete "$1" and this adventure\'s world?',
    ],
    [/^Continuar a aventura de (.+)$/, 'Continue the adventure of $1'],
    [/^Enquanto você esteve fora: (.*)$/, 'While you were away: $1'],
    [/^Uma história de (.+) em (.+)\.$/, 'A story of $1 in $2.'],
    [
      /^⚔️ Armas: (.+)$/,
      (m, l) => `⚔️ Weapons: ${l === 'nenhuma' ? 'none' : l}`,
    ],
    [
      /^🍈 Fruta: (.+)$/,
      (m, n) => `🍈 Fruit: ${n === 'nenhuma' ? 'none' : n}`,
    ],
    [/^Exclusiva de (.+)\.$/, 'Exclusive to $1.'],
  ],
  es: [
    [
      /^Último turno (.+?)\. Toque para continuar de onde parou\.(.*)$/,
      (m, turno, cauda) => {
        const extra = cauda.trim()
          ? ` ${traduzirLivre('es', cauda.trim())}`
          : '';
        return `Último turno ${traduzirLivre('es', turno)}. Toca para continuar donde lo dejaste.${extra}`;
      },
    ],
    [
      /^(.+) bloqueia o caminho\. O combate começou\.$/,
      '$1 bloquea el camino. El combate ha comenzado.',
    ],
    [
      /^(.+) ataca e erra por pouco \((\d+) contra (\d+)\)\.$/,
      '$1 ataca y falla por poco ($2 contra $3).',
    ],
    [/^(.+) acerta um golpe de (\d+) de dano\.$/, '$1 acierta un golpe de $2 de daño.'],
    [
      /^(.+) acerta um golpe brutal, mas voc\u00ea resiste por um fio e fica com 1 de vida\.$/,
      '$1 acierta un golpe brutal, pero resistes al borde y te quedas con 1 de vida.',
    ],
    [
      /^Voc\u00ea aproveita a guarda para recuperar o f\u00f4lego \(\+1 de vida\)\.$/,
      'Aprovechas la guardia para recuperar el aliento (+1 de vida).',
    ],
    [
      /^O ritmo estava parado; o narrador conduziu a cena a um novo rumo\.$/,
      'El ritmo estaba estancado; el narrador llev\u00f3 la escena hacia un nuevo rumbo.',
    ],
    [
      /^Você encontra uma abertura e escapa \((\d+) contra (\d+)\)\.$/,
      'Encuentras una apertura y escapas ($1 contra $2).',
    ],
    [/^Você conseguiu fugir do combate\.$/, 'Lograste huir del combate.'],
    [
      /^A fuga falha \((\d+) contra (\d+)\) e o inimigo avança\.$/,
      'La fuga falla ($1 contra $2) y el enemigo avanza.',
    ],
    [
      /^Seu ataque acerta \((\d+) contra (\d+)\) e causa (\d+) de dano\.$/,
      'Tu ataque acierta ($1 contra $2) y causa $3 de daño.',
    ],
    [
      /^Seu ataque passa de raspão \((\d+) contra (\d+)\)\.$/,
      'Tu ataque pasa rozando ($1 contra $2).',
    ],
    [/^(.+) cai\. A vitória é sua\.$/, '$1 cae. La victoria es tuya.'],
    [
      /^A maré escurece\. Você perdeu o combate\.$/,
      'La marea oscurece. Perdiste el combate.',
    ],
    [/^O combate já terminou\.$/, 'El combate ya terminó.'],
    [/^SEMANA (.+)$/, 'SEMANA $1'],
    [
      /^(.+) em (.+)\. Todos começam do mesmo ponto nesta semana; o que muda é o seu personagem e as suas escolhas\.$/,
      (m, situacao, local) =>
        `${traduzirLivre('es', situacao)} en ${local}. Todos empiezan desde el mismo punto esta semana; lo que cambia es tu personaje y tus elecciones.`,
    ],
    [/^Tecendo o prólogo\.\.\. (\d+)s(.*)$/, 'Tejiendo el prólogo... $1s$2'],
    [/^TURNO (\d+)$/, 'TURNO $1'],
    [/^CAPÍTULO (\d+)$/, 'CAPÍTULO $1'],
    [/^TURNOS (\d+)[–-](\d+)$/, 'TURNOS $1–$2'],
    [/^NÍVEL (\d+)$/, 'NIVEL $1'],
    [
      /^Nível (\d+) · faltam (\d+) XP para o próximo nível$/,
      'Nivel $1 · faltan $2 XP para el próximo nivel',
    ],
    [
      /^Domínio: (\d+)% · evolui com o uso na história\.$/,
      'Maestría: $1% · crece con el uso en la historia.',
    ],
    [/^(\d+) MISSÕES$/, '$1 MISIONES'],
    [/^Mostrando (\d+) de (\d+) turnos$/, 'Mostrando $1 de $2 turnos'],
    [/^Escolhas oferecidas: (.*)$/, 'Opciones ofrecidas: $1'],
    [/^Você recuperou (\d+) de vida\.$/, 'Recuperaste $1 de vida.'],
    [
      /^Recompensa: (.+)\. Você subiu de nível!$/,
      (m, p) => `Recompensa: ${p.replace(/ e /g, ' y ')}. ¡Subiste de nivel!`,
    ],
    [
      /^Recompensa: (.+)\.$/,
      (m, p) => `Recompensa: ${p.replace(/ e /g, ' y ')}.`,
    ],
    [/^Usar (.+)$/, 'Usar $1'],
    [/^Denunciar (.+)$/, 'Denunciar $1'],
    [/^Aumentar (.+)$/, (m, n) => `Aumentar ${traduzirLivre('es', n)}`],
    [/^Diminuir (.+)$/, (m, n) => `Disminuir ${traduzirLivre('es', n)}`],
    [
      /^há (\d+) dias?$/,
      (m, d) => `hace ${d} día${Number(d) > 1 ? 's' : ''}`,
    ],
    [
      /^Apagar "(.+)" e o mundo desta aventura\?$/,
      '¿Eliminar "$1" y el mundo de esta aventura?',
    ],
    [/^Continuar a aventura de (.+)$/, 'Continuar la aventura de $1'],
    [/^Enquanto você esteve fora: (.*)$/, 'Mientras estabas fuera: $1'],
    [/^Uma história de (.+) em (.+)\.$/, 'Una historia de $1 en $2.'],
    [
      /^⚔️ Armas: (.+)$/,
      (m, l) => `⚔️ Armas: ${l === 'nenhuma' ? 'ninguna' : l}`,
    ],
    [
      /^🍈 Fruta: (.+)$/,
      (m, n) => `🍈 Fruta: ${n === 'nenhuma' ? 'ninguna' : n}`,
    ],
    [/^Exclusiva de (.+)\.$/, 'Exclusiva de $1.'],
  ],
};

const MAPAS_DE_TRADUCAO = new Map();

function mapaDeTraducao(idioma) {
  if (!MAPAS_DE_TRADUCAO.has(idioma)) {
    MAPAS_DE_TRADUCAO.set(idioma, {
      ...(FRASES[idioma] || {}),
      ...frasesDosUniversos(idioma),
    });
  }
  return MAPAS_DE_TRADUCAO.get(idioma);
}

export function traduzirLivre(idioma, texto) {
  if (idioma === 'pt' || typeof texto !== 'string') {
    return texto;
  }
  if (!FRASES[idioma]) {
    return texto;
  }
  const mapa = mapaDeTraducao(idioma);
  if (mapa[texto]) {
    return mapa[texto];
  }
  const inicio = texto.match(/^\s*/)?.[0] || '';
  const fim = texto.match(/\s*$/)?.[0] || '';
  const limpo = texto.trim();
  if (mapa[limpo]) {
    return `${inicio}${mapa[limpo]}${fim}`;
  }
  for (const [padrao, troca] of REGRAS_DINAMICAS[idioma] || []) {
    if (padrao.test(limpo)) {
      const resultado = limpo.replace(padrao, troca);
      return `${inicio}${resultado}${fim}`;
    }
  }
  return texto;
}

function interpolar(texto, params) {
  if (!params) {
    return texto;
  }
  return String(texto).replace(/\{(\w+)\}/g, (achou, chave) =>
    params[chave] !== undefined ? params[chave] : achou,
  );
}

export function traduzir(idioma, chave, params) {
  const dicionario = TEXTOS[idioma] || TEXTOS.pt;
  const texto = dicionario[chave] ?? TEXTOS.pt[chave] ?? chave;
  return interpolar(texto, params);
}

let idiomaGlobal = 'pt';

export function obterIdiomaGlobal() {
  return idiomaGlobal;
}

export function definirIdiomaGlobal(valor) {
  if (TEXTOS[valor]) {
    idiomaGlobal = valor;
  }
}

export function idiomaDoDispositivo() {
  const env = globalThis?.process?.env;
  if (env?.JEST_WORKER_ID) {
    return 'pt';
  }
  try {
    const locale = String(
      Intl.DateTimeFormat().resolvedOptions().locale || '',
    ).toLowerCase();
    if (locale.startsWith('pt')) {
      return 'pt';
    }
    if (locale.startsWith('es')) {
      return 'es';
    }
    if (locale.startsWith('en')) {
      return 'en';
    }
  } catch {
    // Sem Intl: cai no padrão internacional.
  }
  return 'en';
}

const ContextoIdioma = createContext({
  idioma: 'pt',
  t: (chave, params) => traduzir('pt', chave, params),
  traduzir: texto => traduzirLivre('pt', texto),
  definirIdioma: () => {},
});

export function IdiomaProvider({ children }) {
  const [idioma, setIdioma] = useState(() => {
    const inicial = idiomaDoDispositivo();
    idiomaGlobal = inicial;
    return inicial;
  });

  useEffect(() => {
    let ativo = true;
    AsyncStorage.getItem(CHAVE)
      .then(valor => {
        if (ativo && valor && TEXTOS[valor]) {
          idiomaGlobal = valor;
          setIdioma(valor);
        }
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  const definirIdioma = useCallback(async novo => {
    if (!TEXTOS[novo]) {
      return;
    }
    idiomaGlobal = novo;
    setIdioma(novo);
    try {
      await AsyncStorage.setItem(CHAVE, novo);
    } catch {
      // Mantém o idioma só nesta sessão.
    }
  }, []);

  const t = useCallback(
    (chave, params) => traduzir(idioma, chave, params),
    [idioma],
  );

  const traduzirTexto = useCallback(
    texto => traduzirLivre(idioma, texto),
    [idioma],
  );

  return (
    <ContextoIdioma.Provider
      value={{ idioma, t, traduzir: traduzirTexto, definirIdioma }}
    >
      {children}
    </ContextoIdioma.Provider>
  );
}

export function useIdioma() {
  return useContext(ContextoIdioma);
}
