const fs = require('fs');
const path = require('path');
let parser;
try {
  parser = require('../node_modules/@babel/parser');
} catch {
  parser = require('@babel/parser');
}

const rootDir = path.resolve(__dirname, '..');
const targets = [path.join(rootDir, 'App.js')];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.jsx')) {
      targets.push(full);
    }
  }
}

walk(path.join(rootDir, 'src'));

let checked = 0;
for (const filePath of targets) {
  const code = fs.readFileSync(filePath, 'utf8');
  parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
  checked += 1;
}
console.log(`Mobile syntax smoke check passed (${checked} files).`);
