import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';

function collectTestFiles(directory: string, out: string[]): void {
  const entries = readdirSync(directory).sort();
  for (const entry of entries) {
    const fullPath = join(directory, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      collectTestFiles(fullPath, out);
    } else if (entry.endsWith('.test.ts')) {
      out.push(relative(process.cwd(), fullPath));
    }
  }
}

const requestedArgs = process.argv.slice(2);
const testFiles: string[] = [];

if (requestedArgs.length > 0) {
  testFiles.push(...requestedArgs);
} else {
  collectTestFiles(join(process.cwd(), 'src'), testFiles);
}

if (testFiles.length === 0) {
  console.error('No *.test.ts files found under src/.');
  process.exit(1);
}

const result = spawnSync('npx', ['tsx', '--test', ...testFiles], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

process.exit(result.status ?? 1);
