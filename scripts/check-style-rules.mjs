import fs from 'fs';
import path from 'path';

const root = path.resolve('src');

function walk(dir) {
  let results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      results = results.concat(walk(fullPath));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

const files = walk(root);
let violations = [];

const arbitraryColorRegex = /\[#(?:[0-9a-fA-F]{3,8})\]|\[(?:rgb|hsl|oklch)\([^\]]*\)\]/g;
const defaultPaletteRegex =
  /\b(?:bg|text|border|ring)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, i) => {
    const lineNumber = i + 1;
    const hexMatch = line.match(/#[0-9a-fA-F]{3,8}\b/);
    if (hexMatch) {
      violations.push(`${file}:${lineNumber}: hex color literal ${hexMatch[0]}`);
    }
    const rawColorMatch = line.match(/\b(?:rgb|rgba|hsl|hsla|oklch)\(/);
    if (rawColorMatch) {
      violations.push(`${file}:${lineNumber}: raw color function ${rawColorMatch[0]}`);
    }
    const arbitraryMatches = line.match(arbitraryColorRegex);
    if (arbitraryMatches) {
      arbitraryMatches.forEach((m) =>
        violations.push(`${file}:${lineNumber}: arbitrary color value ${m}`),
      );
    }
    const paletteMatches = line.match(defaultPaletteRegex);
    if (paletteMatches) {
      paletteMatches.forEach((m) =>
        violations.push(`${file}:${lineNumber}: default Tailwind palette class ${m}`),
      );
    }
    if (line.includes('style=') && /\b(color|background|borderColor|fontFamily)\b/.test(line)) {
      violations.push(`${file}:${lineNumber}: inline style with color/font`);
    }
  });
}

if (violations.length > 0) {
  console.error('Style rule violations found:');
  violations.forEach((v) => console.error('  ' + v));
  process.exit(1);
}
console.log('Style rules passed.');
