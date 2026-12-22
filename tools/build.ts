/** One file, no network: dist/index.html also runs from a USB stick at a booth with no Wi-Fi. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8');
const result = await build({
  entryPoints: [new URL('src/ui/main.ts', root).pathname.replace(/^\/(\w:)/, '$1')],
  bundle: true, minify: true, write: false, format: 'iife', target: 'es2023', legalComments: 'none',
});
const script = result.outputFiles[0]!.text.replaceAll('</script', '<\\/script');
const html = read('src/ui/index.html')
  .replace('/*STYLE*/', () => read('src/ui/style.css'))
  .replace('/*SCRIPT*/', () => script);
mkdirSync(new URL('dist/', root), { recursive: true });
writeFileSync(new URL('dist/index.html', root), html);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(1)} kB`);
