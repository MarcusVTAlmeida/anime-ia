/* eslint-env node */
/**
 * Gera os efeitos sonoros e a trilha ambiente do AnimeIA em WAV (PCM 16-bit)
 * diretamente em android/app/src/main/res/raw. Sem dependências externas.
 * Uso: node scripts/gerar-audio.js
 */
const fs = require('fs');
const path = require('path');

const RATE = 22050;
const destino = path.resolve(
  __dirname,
  '..',
  'android',
  'app',
  'src',
  'main',
  'res',
  'raw',
);

fs.mkdirSync(destino, { recursive: true });

function gravarWav(nome, amostras) {
  const dados = Buffer.alloc(amostras.length * 2);
  amostras.forEach((valor, indice) => {
    const limitado = Math.max(-1, Math.min(1, valor));
    dados.writeInt16LE(Math.round(limitado * 32767), indice * 2);
  });
  const cabecalho = Buffer.alloc(44);
  cabecalho.write('RIFF', 0);
  cabecalho.writeUInt32LE(36 + dados.length, 4);
  cabecalho.write('WAVE', 8);
  cabecalho.write('fmt ', 12);
  cabecalho.writeUInt32LE(16, 16);
  cabecalho.writeUInt16LE(1, 20);
  cabecalho.writeUInt16LE(1, 22);
  cabecalho.writeUInt32LE(RATE, 24);
  cabecalho.writeUInt32LE(RATE * 2, 28);
  cabecalho.writeUInt16LE(2, 32);
  cabecalho.writeUInt16LE(16, 34);
  cabecalho.write('data', 36);
  cabecalho.writeUInt32LE(dados.length, 40);
  const arquivo = path.join(destino, `${nome}.wav`);
  fs.writeFileSync(arquivo, Buffer.concat([cabecalho, dados]));
  return arquivo;
}

function envelope(t, inicio, duracao, ataque = 0.015, cauda = 0.12) {
  const local = t - inicio;
  if (local < 0 || local > duracao) {
    return 0;
  }
  if (local < ataque) {
    return local / ataque;
  }
  const restante = duracao - local;
  if (restante < cauda) {
    return Math.max(0, restante / cauda);
  }
  return 1;
}

function nota(t, inicio, duracao, frequencia, volume = 0.3, ataque, cauda) {
  const env = envelope(t, inicio, duracao, ataque, cauda);
  if (!env) {
    return 0;
  }
  return (
    env *
    volume *
    (Math.sin(2 * Math.PI * frequencia * t) * 0.82 +
      Math.sin(2 * Math.PI * frequencia * 2 * t) * 0.12 +
      Math.sin(2 * Math.PI * frequencia * 3 * t) * 0.06)
  );
}

function montar(duracaoSegundos, gerar) {
  const total = Math.round(RATE * duracaoSegundos);
  const amostras = new Array(total);
  for (let i = 0; i < total; i += 1) {
    amostras[i] = gerar(i / RATE, i, total);
  }
  return amostras;
}

// Clique curto da interface.
gravarWav(
  'sfx_click',
  montar(0.075, t => {
    const env = t < 0.005 ? t / 0.005 : Math.max(0, 1 - (t - 0.005) / 0.07);
    return env * 0.22 * Math.sin(2 * Math.PI * 980 * t);
  }),
);

// Novo turno narrado: duas notas suaves subindo.
gravarWav(
  'sfx_turn',
  montar(0.42, t =>
    nota(t, 0, 0.2, 659.25, 0.22, 0.012, 0.12) +
    nota(t, 0.12, 0.3, 880, 0.22, 0.012, 0.2),
  ),
);

// Vitória em combate ou missão concluída: arpejo ascendente.
gravarWav(
  'sfx_victory',
  montar(0.85, t =>
    nota(t, 0, 0.28, 523.25, 0.22, 0.01, 0.18) +
    nota(t, 0.11, 0.3, 659.25, 0.22, 0.01, 0.2) +
    nota(t, 0.22, 0.32, 783.99, 0.24, 0.01, 0.22) +
    nota(t, 0.36, 0.46, 1046.5, 0.26, 0.01, 0.34),
  ),
);

// Derrota ou fuga: duas notas descendo.
gravarWav(
  'sfx_defeat',
  montar(0.7, t =>
    nota(t, 0, 0.34, 392, 0.22, 0.015, 0.2) +
    nota(t, 0.22, 0.46, 261.63, 0.24, 0.015, 0.34),
  ),
);

// Golpe em combate: baque curto com ruído metálico.
gravarWav(
  'sfx_hit',
  montar(0.24, t => {
    const baque =
      Math.sin(2 * Math.PI * (120 - t * 180) * t) *
      Math.max(0, 1 - t / 0.16) *
      0.42;
    const ruido =
      (Math.random() * 2 - 1) *
      Math.max(0, 1 - t / 0.09) *
      0.16;
    return baque + ruido;
  }),
);

// Trilha ambiente: pad suave em Lá menor, com loop perfeito de 8 segundos.
const frequencias = [110, 165, 220, 330];
gravarWav(
  'trilha_ambiente',
  montar(8, t => {
    const respiracao = 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.125 * t);
    let soma = 0;
    frequencias.forEach((frequencia, indice) => {
      const peso = [0.2, 0.13, 0.1, 0.05][indice];
      const vibrato = Math.sin(2 * Math.PI * 0.25 * t + indice) * 0.35;
      soma +=
        peso *
        respiracao *
        (Math.sin(2 * Math.PI * frequencia * t) +
          vibrato * Math.sin(2 * Math.PI * frequencia * 2 * t) * 0.2);
    });
    return soma;
  }),
);

console.log('Audio gerado em', destino);
