# Política de Privacidade — AnimeIA

**Última atualização:** 13 de dezembro de 2026

O AnimeIA é um RPG narrativo por texto. Esta política explica quais dados o
app usa, por quê e como você pode apagá-los.

**Contato do responsável:** marcusvta1134@gmail.com

> Hospede este arquivo em uma URL pública (por exemplo, GitHub Pages) e informe
> essa URL na Play Console. A loja exige um link acessível sem login.

## 1. Dados que o app trata

### 1.1 Conta (opcional)
Se você entra ou cria uma conta, usamos o **Firebase Authentication** (Google)
para tratar:
- e-mail;
- identificador da conta (UID);
- nome de exibição e foto de perfil (miniatura opcional escolhida na galeria);
- data de criação/acesso.

Você pode usar o app **sem conta** (“Jogar sem conta”). Nesse caso, os dados
ficam apenas no dispositivo.

### 1.2 Conteúdo do jogo
- nome do personagem, estilo de luta, atributos;
- vida, inventário, fruta, Haki, armas e recompensa;
- histórico de turnos, diário, capítulos, missões e mundo persistente;
- textos de abertura e eventos.

Com conta, esses dados podem ser sincronizados no **Cloud Firestore** para
backup e continuidade entre instalações.

### 1.3 Inícios compartilhados (público)
Ao publicar um início de história, ficam públicos:
- título e contexto do início;
- nome do autor (nome do personagem ou “Navegante”);
- texto da abertura e escolhas iniciais.

Não publique dados pessoais nesses campos. Você pode remover o início a
qualquer momento no app.

### 1.4 IA e provedores
Para narrar, o app envia o contexto da aventura (personagem, mundo, memória e
última ação) a um **proxy próprio na Cloudflare Workers**, que encaminha o
pedido a provedores de modelos de IA. Os provedores recebem o texto para gerar
a resposta, mas não recebem sua senha. Não enviamos seu e-mail como parte do
prompt.

### 1.5 Telemetria
A telemetria de funil é **local** (AsyncStorage): contadores e últimos eventos
no seu aparelho, sem envio para servidores nesta versão. Se isso mudar,
atualizaremos esta política e o aviso no app.

### 1.6 Denúncias
Ao denunciar um início compartilhado, guardamos motivo, comentário opcional,
identificador do início, autor do início, data e, se você estiver com conta,
seu UID. Esses dados servem apenas para moderação, não são exibidos
publicamente e não são usados para marketing.

### 1.7 Anúncios (Google AdMob)
O app exibe anúncios do Google AdMob: um banner na barra inferior e, opcionalmente, um anúncio premiado para continuar a jornada após uma derrota. O SDK do AdMob pode coletar identificador de publicidade, dados do dispositivo e endereço IP para exibir e medir anúncios. Antes de inicializar o SDK, o app usa o formulário de consentimento do Google (UMP) quando exigido. O anúncio premiado é sempre opcional e a recusa a anúncios personalizados não impede o uso do app.

### 1.8 O que não fazemos
- Não vendemos dados pessoais.
- Não usamos seus textos para treinar modelos próprios.
- Não acessamos contatos, localização, microfone ou câmera. A galeria só é aberta quando você escolhe uma foto de perfil.

## 2. Bases legais (LGPD/GDPR)
- **Execução de contrato:** fornecer o jogo e sincronizar a conta.
- **Legítimo interesse:** segurança, prevenção de abuso e melhoria do produto
  com métricas locais.
- **Consentimento:** publicação de início compartilhado (ação explícita).

## 3. Compartilhamento
- **Google Firebase** (autenticação, banco de dados e perfil).
- **Google AdMob** (anúncios), conforme o consentimento aplicável.
- **Cloudflare** (proxy de IA).
- **Provedores de modelos de IA** usados pelo proxy.
- **Autoridades**, se exigido por lei.

Não há venda ou aluguel de dados.

## 4. Retenção e exclusão
- Dados locais: apagados ao remover a aventura ou desinstalar o app.
- Conta/Firestore: você pode excluir a conta pelo próprio app em Ajustes >
  Conta, confirmando a senha atual. Isso apaga perfil, dados sincronizados,
  pontuação no ranking das últimas semanas e dados locais. Se preferir,
  também é possível solicitar por e-mail.
- Inícios compartilhados: removidos pelo próprio app ou por solicitação.
- Telemetria local: apagada ao limpar os dados do app.

Para excluir a conta e os dados sincronizados, envie um e-mail para
**marcusvta1134@gmail.com** com o assunto “Excluir conta AnimeIA” e o e-mail
usado no login. Respondemos em até 30 dias.

## 5. Segurança
Usamos HTTPS para Firebase e para o proxy de IA. Nenhum sistema é 100% seguro;
proteja sua senha e evite compartilhar dados sensíveis nas histórias.

## 6. Crianças
O app não é direcionado a menores de 13 anos. Se identificarmos uma conta de
criança, os dados poderão ser removidos.

## 7. Seus direitos
Você pode solicitar acesso, correção, portabilidade ou exclusão dos seus dados
pelo e-mail de contato. Também pode reclamar à autoridade de proteção de dados
do seu país (no Brasil, a ANPD).

## 8. Alterações
Podemos atualizar esta política. A data no topo indica a versão vigente.
Mudanças relevantes serão avisadas no app.

---

# Privacy Policy — AnimeIA (English)

**Last updated:** December 27, 2026

AnimeIA is a text-based narrative RPG. This policy explains what data the app
processes and how to delete it. **Contact:** marcusvta1134@gmail.com

## Data we process
- **Account (optional):** email, UID, display name and optional profile photo
  (a small thumbnail chosen from your gallery) via Firebase Authentication and
  Cloud Firestore. You can play as a guest; then data stays on your device.
- **Game content:** character name, stats, health, inventory, Devil Fruit,
  Haki, weapons, bounty, turn history, journal and persistent world.
- **Shared starts (public):** title, context, author name (account display name or character name / "Navegante"), opening text and
  initial choices. Do not publish personal data there. You can delete your own
  shared start in the app.
- **AI:** the adventure context is sent to our Cloudflare Workers proxy and to
  AI model providers to generate the narration. Your password is never sent.
- **Telemetry:** local-only funnel counters stored on the device. Not uploaded
  in this version.
- **Reports:** when you report a shared start, we store the reason, optional
  note, start id, start author, date and, if signed in, your UID. Used only for
  moderation; never shown publicly or used for marketing.
- **Ads (Google AdMob):** the app shows a bottom banner and an optional rewarded
  ad to continue after a defeat. The AdMob SDK may collect advertising ID,
  device data and IP address to serve and measure ads. Before initializing the
  SDK, the app uses Google's UMP consent form where required. Rewarded ads are
  always optional, and declining personalized ads does not block the app.
- We do not sell data or access contacts, location, microphone or camera. The
  gallery is only opened when you choose a profile photo.

## Sharing
Google Firebase (auth/database/profile), Google AdMob (ads, as permitted by
your consent), Cloudflare (AI proxy), AI model providers, and authorities when
legally required.

## Retention and deletion
Local data is removed with the adventure or by uninstalling the app. To delete
your account and synced data, email **marcusvta1134@gmail.com** with the
subject “Delete AnimeIA account” and the login email. We respond within 30
days.

## Children
Not directed to children under 13.

## Rights
You may request access, correction, portability or deletion via the contact
email. You may also contact your local data protection authority (ANPD in
Brazil).

## Changes
We may update this policy; the date above indicates the current version.
