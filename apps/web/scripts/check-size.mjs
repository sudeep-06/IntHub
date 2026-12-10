import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const ASSETS = 'dist/assets';
const JS_BUDGET = 350 * 1024;
const CSS_BUDGET = 60 * 1024;

function gzipSize(path) {
  return gzipSync(readFileSync(path)).length;
}

function human(bytes) {
  return `${(bytes / 1024).toFixed(1)} kB`;
}

let files;
try {
  files = readdirSync(ASSETS);
} catch {
  console.error(`Build output not found at ${ASSETS}. Run "pnpm build" first.`);
  process.exit(1);
}

let js = 0;
let css = 0;

for (const file of files) {
  const path = join(ASSETS, file);
  if (!statSync(path).isFile()) continue;
  if (file.endsWith('.js')) {
    const size = gzipSize(path);
    js += size;
    console.log(`js   ${file.padEnd(34)} ${human(size).padStart(10)} gzip`);
  } else if (file.endsWith('.css')) {
    const size = gzipSize(path);
    css += size;
    console.log(`css  ${file.padEnd(34)} ${human(size).padStart(10)} gzip`);
  }
}

const html = readFileSync('dist/index.html', 'utf8');
const devEntry = html.includes('/src/');
if (devEntry) {
  console.error('dist/index.html still points at /src/. The build did not rewrite the entry.');
  process.exit(1);
}

const hashedEntry = /<script[^>]+src="\/assets\/[^"]+\.js"/.test(html);
if (!hashedEntry) {
  console.error('dist/index.html has no hashed module script; the built page will not start.');
  process.exit(1);
}

console.log(`\ntotal js  ${human(js)} / budget ${human(JS_BUDGET)}`);
console.log(`total css ${human(css)} / budget ${human(CSS_BUDGET)}`);

if (js > JS_BUDGET || css > CSS_BUDGET) {
  console.error('Bundle budget exceeded.');
  process.exit(1);
}
