import fs from 'fs';
import path from 'path';

const envPath = path.resolve(process.cwd(), '.env');
let env = { ...process.env };

if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();
    if (!(key in env)) {
      env[key] = value;
    }
  }
}

if (env.VITE_API_MODE === 'http' && env.VITE_DEMO_MODE === 'true') {
  console.error(
    'Production builds with VITE_API_MODE=http and VITE_DEMO_MODE=true are not allowed.',
  );
  process.exit(1);
}

console.log('Production config guard passed.');
