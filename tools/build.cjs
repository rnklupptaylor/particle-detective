// Builds build/index.html (one self-contained page) and copies the letters' atoms (build/xyz/*.xyz.gz).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'build');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'xyz'), { recursive: true });
const XYZ_VER = require('crypto').createHash('sha256').update(fs.readdirSync(path.join(root, 'xyz')).filter((f) => f.endsWith('.xyz.gz')).sort().map((f) => f + fs.statSync(path.join(root, 'xyz', f)).size + require('crypto').createHash('sha256').update(fs.readFileSync(path.join(root, 'xyz', f))).digest('hex')).join()).digest('hex').slice(0, 10);
const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/__XYZVER__/g, XYZ_VER);
const html = rd('src/index.html').replace('/*CSS*/', () => rd('src/app.css')).replace('/*DATA*/', () => rd('data/specimen.json').trim()).replace('/*JS*/', () => { const a = rd('src/app.js'), k = a.indexOf('// ------------------------------------------------------------------ start'); return a.slice(0, k) + rd('src/ref.js') + rd('src/analysis.js') + rd('src/notebook.js') + rd('src/darkfield.js') + '\n' + a.slice(k); });
fs.writeFileSync(path.join(out, 'index.html'), html);
{ // course overview page: the app's tables and answer checking, plus src/course.js
  const a = rd('src/app.js'), core = a.slice(0, a.indexOf('// ------------------------------------------------------------------ state'));
  const t = rd('src/course.html').replace('/*CSS*/', () => rd('src/app.css')).replace('/*DATA*/', () => rd('data/specimen.json').trim()).replace('/*JS*/', () => core + rd('src/course.js'));
  fs.writeFileSync(path.join(out, 'course.html'), t);
}
for (const f of fs.readdirSync(path.join(root, 'xyz'))) if (f.endsWith('.xyz.gz')) fs.copyFileSync(path.join(root, 'xyz', f), path.join(out, 'xyz', f));
fs.mkdirSync(path.join(out, 'img'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'src', 'img'))) fs.copyFileSync(path.join(root, 'src', 'img', f), path.join(out, 'img', f));
fs.copyFileSync(path.join(root, '_headers'), path.join(out, '_headers'));
fs.copyFileSync(path.join(root, 'data', 'darkfield.json'), path.join(out, 'darkfield.json'));
console.log('build/index.html', (html.length / 1024).toFixed(0), 'kB');
