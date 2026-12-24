import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { files, site } from '../scripts/build.mjs';
import { createPreviewServer } from '../scripts/serve.mjs';
import { deriveView, formatPayload, selectEditions, validateCatalog } from '../src/model.mjs';

const source = JSON.parse(await readFile(new URL('../src/data/editions.json', import.meta.url), 'utf8'));
const editions = validateCatalog(source);

test('fixture validates with eight immutable, unique records', () => {
  assert.equal(editions.length, 8);
  assert.equal(new Set(editions.map((e) => e.id)).size, 8);
  assert.ok(editions.every(Object.isFrozen));
});

test('validation rejects wrong version, missing fields, duplicate keys, and coercion', () => {
  for (const change of [
    (d) => { d.schemaVersion = '1'; }, (d) => { delete d.editions[0].title; },
    (d) => { d.editions[1].id = d.editions[0].id; }, (d) => { d.editions[0].available = 'true'; },
    (d) => { d.editions[0].pages = 12.5; }, (d) => { d.editions[0].year = 100; },
    (d) => { d.editions[0].cover = 'other'; }, (d) => { d.editions[0].id += '\n'; },
  ]) {
    const d = structuredClone(source); change(d); assert.throws(() => validateCatalog(d), TypeError);
  }
});

test('accent-insensitive matching and combined filters do not mutate the source', () => {
  assert.deepEqual(selectEditions(editions, { q: 'sofia marin', genre: 'Nature', stock: 'in' }).map((e) => e.id), ['FR-002']);
  assert.equal(selectEditions(editions, { stock: 'out' }).length, 2);
  assert.equal(selectEditions(editions, { q: 'not a title' }).length, 0);
  assert.equal(selectEditions(editions, { sort: 'newest' })[0].year, 2026);
  assert.equal(editions[0].id, 'FR-001');
});

test('share URLs restore valid view state and ignore unknown values', () => {
  const view = deriveView('?q=%20atlas%20&edition=FR-004&format=xml&genre=fiction&stock=in&sort=other', editions);
  assert.deepEqual(view, { q: 'atlas', genre: 'all', stock: 'in', sort: 'curated', id: 'FR-004', format: 'xml', scope: 'record' });
});

test('both exported formats preserve typed values and XML escapes literal delimiters', () => {
  const data = { ...editions[0], title: `Notes & Maps <Volume "01">` };
  assert.deepEqual(JSON.parse(formatPayload([data], 'json')).editions, [data]);
  const xml = formatPayload([data], 'xml');
  assert.match(xml, /<edition code="FR-001" available="true">/);
  assert.match(xml, /Notes &amp; Maps &lt;Volume &quot;01&quot;&gt;/);
  assert.throws(() => formatPayload([data], 'text'));
});

test('the release contains exactly the public allowlist and reproducible snapshots', async () => {
  const listing = await readdir(site, { recursive: true, withFileTypes: true });
  const exports = listing.filter((f) => f.isFile()).map((f) =>
    relative(fileURLToPath(site), join(f.parentPath, f.name)).replaceAll('\\', '/'));
  assert.deepEqual(new Set(exports), new Set(files));
  for (const kind of ['json', 'xml']) {
    assert.equal(await readFile(new URL(`data/editions.${kind}`, site), 'utf8'), formatPayload(editions, kind));
  }
});

test('preview works under a GitHub Pages project prefix and keeps project files private', async () => {
  const server = createPreviewServer('/folio-relay/');
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}/folio-relay/`;
  try {
    for (const name of ['', 'app.mjs', 'assets/hero-books.webp', 'data/editions.json', 'data/editions.xml', 'data/editions.xsd']) {
      const response = await fetch(url + name);
      assert.equal(response.status, 200, name);
      assert.ok(response.headers.get('content-type'));
      await response.arrayBuffer();
    }
    for (const file of ['README.md', 'src/index.html', 'package.json']) {
      const response = await fetch(url + file); assert.equal(response.status, 404); await response.text();
    }
  } finally { await new Promise((done) => server.close(done)); }
});
