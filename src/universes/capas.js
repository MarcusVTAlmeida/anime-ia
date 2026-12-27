/**
 * Artes locais dos universos.
 *
 * `capa` é a arte larga usada nos cards da Home, no topo do Universo e como
 * fundo padrão do desafio; `icone` é o recorte quadrado usado em emblemas,
 * miniaturas de aventura, cartão de momento e selo do desafio.
 *
 * Fonte: artes promocionais oficiais dos animes obtidas via catálogo AniList
 * (cdn AniList), © seus respectivos detentores. Para publicação comercial,
 * substitua por artes licenciadas.
 *
 * One Piece, Jujutsu Kaisen, Naruto e Hunter x Hunter usam os banners largos;
 * Dragon Ball usa a arte de grupo do Dragon Ball Z (recorte 16:10) e o ícone
 * do pôster clássico das Esferas do Dragão.
 */
const ARTES = {
  onepiece: {
    capa: require('../../assets/capas/onepiece.jpg'),
    icone: require('../../assets/capas/onepiece-icone.jpg'),
  },
  jujutsu: {
    capa: require('../../assets/capas/jujutsu.jpg'),
    icone: require('../../assets/capas/jujutsu-icone.jpg'),
  },
  naruto: {
    capa: require('../../assets/capas/naruto.jpg'),
    icone: require('../../assets/capas/naruto-icone.jpg'),
  },
  dragonball: {
    capa: require('../../assets/capas/dragonball.jpg'),
    icone: require('../../assets/capas/dragonball-icone.jpg'),
  },
  hunterxhunter: {
    capa: require('../../assets/capas/hunterxhunter.jpg'),
    icone: require('../../assets/capas/hunterxhunter-icone.jpg'),
  },
};

export function capaDoUniverso(universoId) {
  return ARTES[universoId]?.capa || null;
}

export function iconeDoUniverso(universoId) {
  return ARTES[universoId]?.icone || null;
}
