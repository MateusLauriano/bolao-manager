import { log } from 'node:console';
import { readFileSync, readdirSync } from 'node:fs';

const path = 'dist/client/assets';
const scripts = readdirSync(path).filter((file) => file.endsWith('.js'));
if (!scripts.length) throw new Error('Build do cliente ausente.');
for (const file of scripts) {
  const contents = readFileSync(`${path}/${file}`, 'utf8');
  if (
    /GMAIL_(CLIENT_SECRET|REFRESH_TOKEN)|PARTICIPANT_AUTH_SECRET|oauth2\.googleapis\.com\/token|gmail\.googleapis\.com\/gmail|Nenhum código no provedor simulado/.test(
      contents,
    )
  ) {
    throw new Error(
      'O código do provedor de e-mail ou da configuração privada está presente no build.',
    );
  }
  if (/Entrar como administrador|Cenário demonstrativo carregado/.test(contents)) {
    throw new Error('O código da demonstração está presente no build.');
  }
}
log('Build de produção sem código ou fixtures demonstrativas.');
