import { fileURLToPath } from 'node:url';
import { readEnvFile } from '@repo/env';

export default function globalSetup(): void {
  const env = readEnvFile(fileURLToPath(new URL('../rest-server/e2e.env', import.meta.url)));

  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is missing from apps/rest-server/e2e.env.');
  }

  const databaseUrl = new URL(env.DATABASE_URL);
  if (
    !['localhost', '127.0.0.1'].includes(databaseUrl.hostname) ||
    databaseUrl.port !== '5443' ||
    databaseUrl.pathname !== '/quest_board_test'
  ) {
    throw new Error('E2E must use the local quest_board_test database on port 5443.');
  }
}
