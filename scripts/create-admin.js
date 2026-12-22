// Compatibility wrapper; set ADMIN_EMAIL and ADMIN_PASSWORD before running.
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const result = spawnSync(command, ['--filter', '@korrectng/backend', 'create-admin'], {
  cwd: path.resolve(__dirname, '..'),
  env: process.env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.error) {
  console.error('Could not start the backend admin provisioning command:', result.error.message);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
