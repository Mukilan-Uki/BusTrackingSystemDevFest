import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

for (const path of ['src', 'test']) {
  for (const file of await readdir(path, { recursive: true })) {
    if (!file.endsWith('.js')) continue;
    const result = spawnSync(process.execPath, ['--check', `${path}/${file}`], { stdio: 'inherit' });
    if (result.status !== 0) process.exitCode = 1;
  }
}
