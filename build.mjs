import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

// 1) bundle the game logic
await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'esm',
  outfile: 'app.js',
  minify: true,
  target: ['es2022'],
  legalComments: 'none',
});
const js = await readFile('app.js', 'utf8');

// 2) build css + inline the persian font
let css = await readFile('src/style.css', 'utf8');
for (const w of [400, 700, 900]) {
  const b64 = (await readFile(`vendor/vazirmatn-arabic-${w}.woff2`)).toString('base64');
  css = css.replace(
    `url('/vendor/vazirmatn-arabic-${w}.woff2') format('woff2')`,
    () => `url(data:font/woff2;base64,${b64}) format('woff2')`
  );
}

// 3) assemble a single self-contained html file
// IMPORTANT: use replacer FUNCTIONS, not strings.  The minified three.js bundle
// contains the sequences `$&`, `$'` and `$\`` which String.replace() treats as
// special replacement patterns — that silently corrupted the bundle and made
// the game hang on the loading screen.
let html = await readFile('src/template.html', 'utf8');
html = html
  .replace(
    '<link rel="stylesheet" href="/src/style.css" />',
    () => `<style>\n${css}\n</style>`
  )
  .replace(
    '<script type="module" src="/src/main.js"></script>',
    () => `<script type="module">\n${js}\n</script>`
  );

// 4) write both the deployable dist file and the repo-root index.html
await mkdir('dist', { recursive: true });   // dist/ is gitignored, so create it
await writeFile('dist/index.html', html);
await writeFile('index.html', html);

const kb = (html.length / 1024).toFixed(0);
console.log(`✅ built dist/index.html + index.html (${kb} KB, fully self-contained)`);
