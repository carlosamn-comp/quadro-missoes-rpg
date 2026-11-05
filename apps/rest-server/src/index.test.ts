import { describe, expect, it } from 'bun:test';

async function getConfiguredEnvFile(envFile?: string): Promise<string> {
  // Keep module mocks and bootstrap signal handlers out of the shared API test process.
  const child = Bun.spawn(
    [
      process.execPath,
      '--no-env-file',
      '--eval',
      `
        import { mock } from 'bun:test';

        mock.module('./server.config.js', () => ({
          configureServer: async envFile => {
            process.stdout.write(envFile);
            return { stop: async () => {} };
          },
        }));

        await import('./index.ts');
      `,
    ],
    {
      cwd: import.meta.dir,
      env: { ...process.env, ENV_FILE: envFile },
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 4_000,
    },
  );

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);

  expect(stderr).toBe('');
  expect(exitCode).toBe(0);
  return stdout;
}

describe('Unit - server bootstrap', () => {
  it('should pass ENV_FILE to configureServer when set', async () => {
    expect(await getConfiguredEnvFile('e2e.env')).toBe('e2e.env');
  });

  it('should default to .env when ENV_FILE is not set', async () => {
    expect(await getConfiguredEnvFile()).toBe('.env');
  });
});
