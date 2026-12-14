// PL-16 budget: app code (HTML+CSS+JS incl. sw.js and manifest) <= 60 KB; whole precache incl. icons <= 250 KB.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const code = ['index.html', 'styles.css', 'store.js', 'app.js', 'sw.js', 'manifest.webmanifest'];
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const shell = [...new Set(sw.match(/var SHELL=\[([\s\S]*?)\];/)[1].match(/'([^']+)'/g).map(s => s.slice(1, -1)).map(u => (u === './' ? './index.html' : u)))].concat('./sw.js');
const kb = fs_ => (fs_.reduce((a, f) => a + fs.statSync(path.join(ROOT, f)).size, 0) / 1024);
const c = kb(code), p = kb(shell);
console.log('app code ' + c.toFixed(1) + ' KB (budget 60) · precache ' + p.toFixed(1) + ' KB (budget 250)');
if (c > 60 || p > 250) process.exit(1);
