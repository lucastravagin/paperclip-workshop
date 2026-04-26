/**
 * Seed script — cria o primeiro operador do portal.
 *
 * Uso: npx tsx server/seed.ts
 */

import { getDb, createTables } from './db/client.js';
import { createOperator } from './services/auth-service.js';

async function main() {
  const db = getDb();
  createTables(db);

  try {
    const operator = await createOperator('admin', 'admin123', 'Administrador');
    console.log('✅ Operador criado com sucesso:');
    console.log(`   Usuário: admin`);
    console.log(`   Senha: admin123`);
    console.log(`   ID: ${operator.id}`);
  } catch (err) {
    const msg = (err as Error).message;
    if (msg.includes('UNIQUE')) {
      console.log('ℹ️  Operador "admin" já existe.');
    } else {
      console.error('❌ Erro:', msg);
      process.exit(1);
    }
  }
}

main();
