export const VALINOR_SONGS = [
  {
    key: 'etude',
    title: 'Étude Op. 10 No. 3 in E major',
    credit: 'Frédéric Chopin',
    titleBlock: {
      title: 'ÉTUDE',
      subtitle: 'In E major, Op. 10 No. 3 · “Tristesse”',
      composer: 'Frédéric Chopin',
      tempo: 'Lento, ma non troppo',
    },
    scoreId: '3017a247945ab182e8eb7e356d38016958e1cfb2778c739272c45296a5ac4054',
    devMxlUrl: '/__midgard_dev__/valinor-etude.mxl',
    referenceFile: 'f-chopin-etude-in-e-major-op10-no3-tristesse.pdf',
  },
  {
    key: 'o-christmas-tree',
    title: 'O Christmas Tree',
    credit: 'Vince Guaraldi',
    titleBlock: {
      title: 'O TANNENBAUM',
      composer: 'Traditional',
      arranger: 'Vince Guaraldi',
      transcriber: 'Ryan Schnautz',
      tempo: '♩ = 76',
    },
    scoreId: '85d43f6413c82d9e50ccfa9984a053c049c5782aede6a614bcc98d13cbe94ec0',
    devMxlUrl: '/__midgard_dev__/valinor-o-christmas-tree.mxl',
    referenceFile: 'o-christmas-tree-vince-guaraldi.pdf',
  },
  {
    key: 'etude-torrent',
    title: 'Étude Op. 10 No. 4 in C minor',
    credit: 'Frédéric Chopin',
    titleBlock: {
      title: 'ÉTUDE',
      subtitle: 'In C minor, Op. 10 No. 4 · “Torrent”',
      composer: 'Frédéric Chopin',
      tempo: 'Presto',
    },
    scoreId: '9a565c3d7605f1b0d74629d1e083fc35c7fc4404ab420478e569c7f9210026b1',
    devMxlUrl: '/__midgard_dev__/valinor-etude-torrent.mxl',
    referenceFile: 'etude-no-4-in-c-minor-torrent-op-10-frederic-chopin.pdf',
  },
] as const;

export type ValinorSongChoice = (typeof VALINOR_SONGS)[number];
