// bundles src/ and three.js into one page that opens with a double click
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', write: false, minifySyntax: true, minifyWhitespace: true, legalComments: 'none' });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
writeFileSync('six-wings.html', readFileSync('src/page.html', 'utf8').replace('/*FILM*/', () => js));
console.log('six-wings.html', (js.length / 1e6).toFixed(2), 'MB');
