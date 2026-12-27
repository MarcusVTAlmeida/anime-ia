import fs from 'fs';
import path from 'path';

describe('MainActivity Android', () => {
  test('descarta fragments restaurados pelo Android para não derrubar o app', () => {
    const arquivo = path.resolve(
      __dirname,
      '..',
      'android',
      'app',
      'src',
      'main',
      'java',
      'com',
      'animeia',
      'MainActivity.kt',
    );
    const conteudo = fs.readFileSync(arquivo, 'utf8');

    expect(conteudo).toMatch(
      /override fun onCreate\(savedInstanceState: Bundle\?\)/,
    );
    expect(conteudo).toContain('super.onCreate(null)');
  });
});
