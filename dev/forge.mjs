// Runs the Forge CLI with Windows' own tools first on the PATH.
// On Windows the CLI calls whoami.exe to secure its login file and deletes that file if the call
// fails. Git Bash puts a different whoami.exe first, so running forge there would log you out.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const env = { ...process.env };
if (process.platform === 'win32') {
  const key = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'Path';
  env[key] = `${path.join(env.SystemRoot ?? 'C:\\Windows', 'System32')};${env[key] ?? ''}`;
}
const cli = fileURLToPath(new URL('../node_modules/@forge/cli/out/bin/cli.js', import.meta.url));

const { status } = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { stdio: 'inherit', env });
process.exit(status ?? 1);
