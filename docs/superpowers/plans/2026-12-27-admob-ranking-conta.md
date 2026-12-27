# AdMob, ranking por usuário e tela de conta — plano

**Goal:** Integrar AdMob (banner fixo + intersticial premiado para reviver ao morrer), transformar o ranking semanal em pontuação por conta com nome/foto do perfil e criar a tela de gerenciamento de conta no Firebase.

**Architecture:** IDs de anúncio oficiais de teste por padrão; IDs reais só em build de loja via arquivo local ignorado. O perfil fica em `users/{uid}` (nome, foto pequena em base64) e é espelhado no doc de ranking para leitura pública. Pontos semanais são acumulados por conta a partir de turnos do Desafio semanal. A morte vira uma escolha (anúncio premiado ou aceitar o fim) antes do epílogo.

**Tech Stack:** React Native 0.88, `react-native-google-mobile-ads@17`, `react-native-image-picker@8`, Firebase Auth/Firestore (Spark), Jest.

**Spec:** decisões aprovadas na conversa (27/12/2026).

## Global Constraints
- Sem ID real de AdMob em arquivo versionado; testes usam TestIds oficiais do Google.
- Sem Storage no Firebase (Spark): foto pequena em base64 no Firestore (limite ~100 KB).
- Textos PT/EN/ES; sem mencionar IA/API.
- Não quebrar saves nem os 309 testes existentes.

## Review Focus
- App fechado na tela de morte: ao reabrir, a escolha (reviver/aceitar fim) continua disponível.
- Anúncio indisponível/sem rede: “Aceitar o fim” sempre funciona; nada de tela presa.
- Exclusão de conta sem login recente: pede senha, reautentica, apaga Auth + Firestore + ranking + dados locais.
- Troca de nome/foto reflete no ranking da semana atual sem precisar jogar outro turno.
- Pontos não diminuem ao trocar de personagem/história nem ao reiniciar o desafio.

## Tasks
- [ ] **1. Dependências**: instalar `react-native-google-mobile-ads` e `react-native-image-picker`; mocks no Jest; app.json com App ID de teste; ProGuard do UMP.
- [ ] **2. Perfil**: `src/services/perfil.js` (obter/salvar/cache, nome padrão, foto base64, espelhar no ranking) + `src/ui/Avatar.js`; testes.
- [ ] **3. Auth/conta**: `alterarEmail`, `alterarSenha`, `excluirConta(senha)` com reautenticação, remoção de ranking/dados locais; testes.
- [ ] **4. Ranking por usuário**: progresso semanal local + envio por conta em `rankingDesafio.js`; `temporadaDesafio`/`GameContext` ajustados; tela com foto/nome/pontos; regras Firestore; testes.
- [ ] **5. Tela de conta**: `ContaScreen` (foto, nome, e-mail, senha, sair, excluir), rota no `RootNavigator`, seção Conta em Ajustes; i18n; testes.
- [ ] **6. AdMob**: `src/ads/` (consentimento/init, banner, premiado), banner na `BarraAbas`, fluxo de morte/reviver em `GameContext` + `HistoriaScreen`; build script com IDs reais locais; testes.
- [ ] **7. Validação**: Jest + ESLint, deploy das regras, build release, instalar no aparelho e testar fluxos.
