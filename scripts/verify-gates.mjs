import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function expectFailure(label, fn) {
  try {
    fn();
    console.error(`FAIL: ${label} did not fail as expected.`);
    process.exitCode = 1;
  } catch (error) {
    const status =
      error && typeof error === 'object' && 'status' in error ? error.status : undefined;
    if (typeof status === 'number' && status !== 0) {
      console.log(`PASS: ${label} failed as expected (exit ${status}).`);
    } else {
      console.error(`ERROR: ${label} threw unexpectedly.`, error);
      process.exitCode = 1;
    }
  }
}

const boundaryFixture = path.resolve('src/domain/__boundary_violation__.ts');
const styleFixture = path.resolve('src/__style_violation__.ts');

try {
  fs.writeFileSync(
    boundaryFixture,
    "import { cn } from '../lib/cn';\nexport const violation = cn;\n",
    'utf8',
  );
  expectFailure('boundary rule', () => {
    execSync('npm run boundaries', { stdio: 'pipe' });
  });
} finally {
  fs.rmSync(boundaryFixture, { force: true });
}

try {
  fs.writeFileSync(styleFixture, "export const badColor = '#ff0000';\n", 'utf8');
  expectFailure('style rule', () => {
    execSync('npm run style-rules', { stdio: 'pipe' });
  });
} finally {
  fs.rmSync(styleFixture, { force: true });
}

expectFailure('production config guard', () => {
  execFileSync(process.execPath, ['scripts/guard-prod-config.mjs'], {
    stdio: 'pipe',
    env: {
      ...process.env,
      VITE_API_MODE: 'http',
      VITE_DEMO_MODE: 'true',
    },
  });
});

if (process.exitCode && process.exitCode !== 0) {
  process.exit(process.exitCode);
}
console.log('All gate negative checks passed.');
