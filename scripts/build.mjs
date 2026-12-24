import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { formatPayload, validateCatalog } from '../src/model.mjs';

const source = new URL('../src/', import.meta.url);
export const site = new URL('../site/', import.meta.url);
export const files = Object.freeze([
  '.nojekyll', 'index.html', 'styles.css', 'app.mjs', 'model.mjs', 'assets/mark.svg',
  'assets/hero-books.webp', 'data/editions.json', 'data/editions.xml', 'data/editions.xsd',
]);
const generated = new Set(['.nojekyll', 'data/editions.json', 'data/editions.xml']);

export async function build() {
  const editions = validateCatalog(JSON.parse(await readFile(new URL('data/editions.json', source), 'utf8')));
  await rm(site, { recursive: true, force: true });
  await mkdir(new URL('data/', site), { recursive: true });
  await mkdir(new URL('assets/', site));
  await Promise.all(files.filter((file) => !generated.has(file))
    .map((file) => cp(new URL(file, source), new URL(file, site))));
  for (const format of ['json', 'xml']) {
    await writeFile(new URL(`data/editions.${format}`, site), formatPayload(editions, format));
  }
  await writeFile(new URL('.nojekyll', site), '');
  console.log(`Built ${files.length} static files and two equivalent feeds for ${editions.length} editions.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
