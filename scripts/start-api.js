/**
 * Start PHP API with SQLite extensions (Windows-safe).
 * Runs migrations first, then serves api/public on :8000.
 */
const { spawn } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const phpIni = path.join(root, 'api', 'php.ini');
const isWin = process.platform === 'win32';
const php = isWin ? 'php' : 'php';

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: root,
      env: { ...process.env, PHPRC: phpIni },
      stdio: 'inherit',
      shell: isWin,
    });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))));
  });
}

async function main() {
  console.log('[api] Applying migrations…');
  await run(php, ['api/migrate.php']);
  console.log('[api] Listening on http://0.0.0.0:8000');
  const server = spawn(php, ['-S', '0.0.0.0:8000', '-t', 'api/public'], {
    cwd: root,
    env: { ...process.env, PHPRC: phpIni },
    stdio: 'inherit',
    shell: isWin,
  });
  server.on('error', (err) => {
    console.error('[api] Failed to start PHP:', err.message);
    process.exit(1);
  });
  server.on('exit', (code) => process.exit(code ?? 0));
}

main().catch((err) => {
  console.error('[api]', err.message);
  process.exit(1);
});
