import { hashPassword } from '../src/infrastructure/security/password.js';
import type { Database } from '../src/infrastructure/persistence/postgres.js';
import { administrators, memberships, pools } from '../src/infrastructure/persistence/schema.js';

export const password = 'senha fictícia para testes';

export async function provisionTestPool(db: Database, login: string) {
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [admin] = await tx.insert(administrators).values({ login, passwordHash }).returning();
    const [pool] = await tx
      .insert(pools)
      .values({ name: `Bolão fictício ${login}` })
      .returning();
    await tx.insert(memberships).values({ poolId: pool.id, administratorId: admin.id });
    return pool.id;
  });
}
