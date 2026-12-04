import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cli = require.resolve('electron-builder/out/cli/cli.js');
const args = process.argv.slice(2);
const linux = args.some((arg) => ['--linux', '-l'].includes(arg));
const otherPlatform = args.some((arg) => ['--win', '--windows', '-w', '--mac', '--macos', '-m'].includes(arg));

// Chromium's setuid sandbox launcher cannot start from a path containing spaces.
if (!otherPlatform && (linux || process.platform === 'linux')) args.unshift('-c.productName=mospolytech-records');

const result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
