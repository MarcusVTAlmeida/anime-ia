/* eslint-env node */
/**
 * Gera a trilha ambiente do AnimeIA em WAV (PCM 16-bit) diretamente em
 * android/app/src/main/res/raw. Sem dependências externas.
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

function montar(duracaoSegundos, gerar) {
  const total = Math.round(RATE * duracaoSegundos);
  const amostras = new Array(total);
  for (let i = 0; i < total; i += 1) {
    amostras[i] = gerar(i / RATE);
  }
  return amostras;
}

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

console.log('Trilha gerada em', destino);
