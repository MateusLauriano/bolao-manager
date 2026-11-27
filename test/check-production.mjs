import { log } from 'node:console';
import { readFileSync, readdirSync } from 'node:fs';

const path = 'dist/client/assets';
const scripts = readdirSync(path).filter((file) => file.endsWith('.js'));
if (!scripts.length) throw new Error('Build do cliente ausente.');
for (const file of scripts) {
  const contents = readFileSync(`${path}/${file}`, 'utf8');
  if (/Entrar como administrador|Cenário demonstrativo carregado/.test(contents)) {
    throw new Error('O código da demonstração está presente no build.');
  }
}
log('Build de produção sem código ou fixtures demonstrativas.');
