// Sets the service-worker cache name from a content hash of every precached file (code + icons).
// Swapping any file (e.g. an icon at the same path) changes the hash, so clients get a fresh cache.
//   node scripts/stamp-sw.cjs          rewrite sw.js in place
//   node scripts/stamp-sw.cjs --check  exit 1 if sw.js is not stamped for the current files
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const swPath = path.join(ROOT, 'sw.js');
function compute() {
  const sw = fs.readFileSync(swPath, 'utf8');
  const list = sw.match(/var SHELL=\[([\s\S]*?)\];/)[1].match(/'([^']+)'/g).map(s => s.slice(1, -1));
  const files = [...new Set(list.map(u => (u === './' ? './index.html' : u)))].sort();
  const h = crypto.createHash('sha256');
  for (const f of files) { h.update(f + '\0'); h.update(fs.readFileSync(path.join(ROOT, f))); h.update('\0'); }
  // sw.js itself, minus its own stamp, so logic changes in the worker also bump the cache
  h.update(sw.replace(/var CACHE='[^']*';/, ''));
  return { sw, files, name: 'packlist-v2-' + h.digest('hex').slice(0, 12) };
}
const { sw, files, name } = compute();
const current = (sw.match(/var CACHE='([^']*)';/) || [])[1];
if (process.argv.includes('--check')) {
  if (current !== name) { console.error('sw.js cache ' + current + ' is stale; expected ' + name + '. Run: npm run stamp'); process.exit(1); }
  console.log('sw.js stamp OK: ' + name + ' (' + files.length + ' files)');
} else {
  fs.writeFileSync(swPath, sw.replace(/var CACHE='[^']*';/, "var CACHE='" + name + "';"));
  console.log((current === name ? 'unchanged: ' : 'stamped: ') + name + ' (' + files.length + ' files)');
}
