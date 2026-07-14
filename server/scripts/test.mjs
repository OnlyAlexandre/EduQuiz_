// Roda a suíte de testes com os emuladores necessários:
// - Firestore: container Docker (ver docker-compose.yml) — a JVM não sobe neste host.
// - Auth + Storage: emuladores nativos via `firebase emulators:exec`.
// O Admin SDK dos testes encontra o Firestore pelo env FIRESTORE_EMULATOR_HOST.
import { spawnSync } from 'node:child_process';

function sh(cmd, extraEnv = {}) {
  const res = spawnSync(cmd, {
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
  return res.status ?? 1;
}

const probe = spawnSync('docker info', { shell: true, stdio: 'ignore' });
if (probe.status !== 0) {
  console.error('[test] Docker Engine indisponível. Abra o Docker Desktop e rode `npm test` de novo.');
  process.exit(1);
}

let code = sh('docker compose up -d --wait firestore');
if (code !== 0) {
  console.error('[test] Falha ao subir o emulador do Firestore via docker compose.');
  process.exit(code);
}

code = sh('firebase emulators:exec --only auth,storage --project eduquiz-test "vitest run"', {
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
});
process.exit(code);
