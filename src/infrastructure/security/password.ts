import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: Buffer.from(password),
        nonce: salt,
        parallelism: 1,
        tagLength: 32,
        memory: 65536,
        passes: 3,
      },
      (error, digest) => (error ? reject(error) : resolve(digest)),
    );
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const digest = await derive(password, salt);
  return `$argon2id$v=19$m=65536,t=3,p=1$${salt.toString('base64')}$${digest.toString('base64')}`;
}

export async function verifyPassword(password: string, stored?: string) {
  const match = stored?.match(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$([\w+/]{22}==)\$([\w+/]{43}=)$/);
  const digest = await derive(password, match ? Buffer.from(match[1], 'base64') : Buffer.alloc(16));
  return match ? timingSafeEqual(digest, Buffer.from(match[2], 'base64')) : false;
}
