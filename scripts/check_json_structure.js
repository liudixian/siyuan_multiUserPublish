const fs = require('fs');
const path = process.argv[2];
const s = fs.readFileSync(path, 'utf8');
let depth = 0;
let inStr = false;
let esc = false;
for (let i = 0; i < s.length; i++) {
  const ch = s[i];
  if (!esc && ch === '\\') { esc = true; continue; }
  if (!esc && ch === '"') { inStr = !inStr; }
  else if (!inStr) {
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
  }
  if (depth === 0) {
    console.log('Depth zero at pos', i);
    console.log('Context:\n' + s.slice(Math.max(0, i-80), i+80));
    break;
  }
  esc = false;
}
console.log('Final depth', depth);
