const {
  MODELOS_GRATUITOS,
  idsGratuitos,
  modelosDisponiveis,
  executarComFallback,
} = require('../functions/modelos');

describe('fallback de modelos gratuitos', () => {
  test('lista todos os modelos gratuitos do OpenCode Go', () => {
    expect(idsGratuitos()).toEqual([
      'hungerg-free',
      'hy4-flash-free',
      'beam-free',
      'iceman-contributor-free',
    ]);
    expect(MODELOS_GRATUITOS).toHaveLength(4);
  });

  test('coloca um modelo gratuito preferido na frente', () => {
    expect(modelosDisponiveis('hungerg-free')).toEqual([
      'hungerg-free',
      'hy4-flash-free',
      'beam-free',
      'iceman-contributor-free',
    ]);
  });

  test('ignora modelo pago e mantém apenas os gratuitos', () => {
    expect(modelosDisponiveis('deepseek-v4.1-flash')).toEqual(
      idsGratuitos(),
    );
  });

  test('tenta o próximo modelo quando o primeiro falha', async () => {
    const chamadas = [];
    const resultado = await executarComFallback(async modelo => {
      chamadas.push(modelo);
      if (modelo === 'hungerg-free') {
        const erro = new Error('limite');
        erro.status = 429;
        throw erro;
      }
      return { content: 'resposta do fallback', modelo };
    });

    expect(chamadas).toEqual(['hungerg-free', 'hy4-flash-free']);
    expect(resultado).toEqual({
      content: 'resposta do fallback',
      modelo: 'hy4-flash-free',
    });
  });

  test('devolve as falhas quando todos os modelos falham', async () => {
    const chamadas = [];

    await expect(
      executarComFallback(async modelo => {
        chamadas.push(modelo);
        const erro = new Error('indisponível');
        erro.status = 503;
        throw erro;
      }),
    ).rejects.toMatchObject({
      message: expect.stringMatching(/nenhum modelo gratuito/i),
      falhas: expect.arrayContaining([
        { modelo: 'hy4-flash-free', status: 503 },
        { modelo: 'hungerg-free', status: 503 },
        { modelo: 'beam-free', status: 503 },
        { modelo: 'iceman-contributor-free', status: 503 },
      ]),
    });

    expect(chamadas).toHaveLength(4);
  });
});
