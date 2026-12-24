import { GENRES, deriveView, formatPayload, selectEditions, validateCatalog } from './model.mjs';

const byId = (id) => document.getElementById(id);
const search = byId('search');
const genre = byId('genre');
const stock = byId('stock');
const sort = byId('sort');
const scope = byId('scope');
const editionPicker = byId('edition');
const grid = byId('edition-grid');
const payload = byId('payload');
const payloadName = byId('payload-name');
const copyStatus = byId('copy-status');
const results = byId('results');
const switches = [...byId('format-switch').querySelectorAll('button[data-format]')];
const copy = byId('copy-payload');
const download = byId('download-payload');
const retry = byId('retry-catalog');
const filterForm = byId('filter-form');
const reset = byId('reset-filters');
const formatNames = { json: 'JSON', xml: 'XML' };
const defaults = { q: '', genre: 'all', stock: 'all', sort: 'curated' };
let editions = [];
let byCode = new Map();
let view;
let currentPayload = '';
let fileName = '';

function make(tag, className, label) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (label !== undefined) element.textContent = label;
  return element;
}

function createEditionCard(e) {
  const item = make('li', 'edition');
  const cover = make('div', `cover palette-${e.cover}`);
  cover.setAttribute('aria-hidden', 'true');
  const coverBook = make('div', 'cover-book');
  coverBook.append(make('span', '', Array.from(e.title)[0]));
  cover.append(make('span', 'cover-index', e.id), coverBook);
  const meta = make('div', 'edition-meta');
  meta.append(make('span', '', e.genre), make('span', e.available ? 'availability' : 'availability out',
    e.available ? 'Available' : 'Unavailable'));
  const details = make('div', 'edition-details');
  details.append(make('span', '', String(e.year)), make('span', '', `${e.pages} pages`),
    make('span', '', e.format));
  const inspect = make('button', 'inspect button secondary', 'Inspect edition');
  inspect.type = 'button'; inspect.dataset.inspect = e.id;
  inspect.setAttribute('aria-label', `Inspect edition: ${e.title}`);
  const arrow = make('span', '', '↗'); arrow.setAttribute('aria-hidden', 'true'); inspect.append(arrow);
  const text = make('div', 'edition-body');
  text.append(meta, make('h3', '', e.title), make('p', 'edition-creator', e.creator), details, inspect);
  item.append(cover, text);
  return item;
}

function setUrl() {
  const url = new URL(location.href);
  const values = { ...defaults, edition: editions[0].id, scope: 'record', format: 'json' };
  for (const [key, original] of Object.entries(values)) {
    const value = key === 'edition' ? view.id : view[key];
    if (value === original) url.searchParams.delete(key); else url.searchParams.set(key, value);
  }
  if (url.href !== location.href) history.replaceState(null, '', url);
}

function setFilterControls() {
  search.value = view.q; genre.value = view.genre; stock.value = view.stock; sort.value = view.sort;
}

function renderCatalog() {
  const matching = selectEditions(editions, view);
  grid.replaceChildren(...matching.map(createEditionCard));
  byId('no-editions').hidden = matching.length !== 0;
  const filtered = Object.keys(defaults).some((key) => view[key] !== defaults[key]);
  reset.hidden = !filtered;
  results.textContent = `Showing ${matching.length} of ${editions.length} editions`;
}

function colorCode(source, language) {
  // Build text nodes rather than interpreting either interchange format as HTML.
  const tokens = language === 'json'
    ? /"(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|\b(?:true|false|\d+)\b/g
    : /<\?[^>]+\?>|<\/?[A-Za-z][^>]*>|&(?:amp|lt|gt|quot|apos);/g;
  const parts = document.createDocumentFragment();
  let start = 0;
  for (const match of source.matchAll(tokens)) {
    if (match.index > start) parts.append(source.slice(start, match.index));
    const token = match[0];
    const key = language === 'xml' || /^\s*:/.test(source.slice(match.index + token.length));
    parts.append(make('span', key ? 'code-key' : token.startsWith('"') ? 'code-string' : 'code-literal', token));
    start = match.index + token.length;
  }
  parts.append(source.slice(start));
  payload.replaceChildren(parts);
}

function renderWorkbench() {
  const all = view.scope === 'full';
  const edition = byCode.get(view.id);
  scope.value = view.scope;
  editionPicker.value = view.id;
  editionPicker.disabled = all;
  byId('record-description').textContent = all ? 'The complete catalog, independent of shelf filters.' : edition.summary;
  currentPayload = formatPayload(all ? editions : [edition], view.format);
  fileName = `folio-relay-${all ? 'catalog' : edition.id.toLowerCase()}.${view.format}`;
  payloadName.textContent = `${fileName} · ${formatNames[view.format]}`;
  colorCode(currentPayload, view.format);
  byId('payload-scroll').scrollTo(0, 0);
  copyStatus.textContent = '';
  for (const button of switches) button.setAttribute('aria-pressed', String(button.dataset.format === view.format));
}

function applyFilters() {
  if (!view) return;
  Object.assign(view, { q: search.value.trim(), genre: genre.value, stock: stock.value, sort: sort.value });
  setUrl(); renderCatalog();
}

filterForm.addEventListener('submit', (event) => event.preventDefault());
search.addEventListener('input', applyFilters);
for (const control of [genre, stock, sort]) control.addEventListener('change', applyFilters);
reset.addEventListener('click', () => {
  Object.assign(view, defaults);
  setFilterControls(); setUrl(); renderCatalog(); search.focus();
});
grid.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest('button[data-inspect]');
  if (!button || !byCode.has(button.dataset.inspect)) return;
  view.id = button.dataset.inspect; view.scope = 'record';
  setUrl(); renderWorkbench();
  const title = byId('workbench-title');
  title.focus({ preventScroll: true }); title.scrollIntoView({ block: 'start' });
});
for (const button of switches) button.addEventListener('click', () => {
  view.format = button.dataset.format; setUrl(); renderWorkbench();
});
for (const field of [editionPicker, scope]) field.addEventListener('change', () => {
  view.id = editionPicker.value; view.scope = scope.value; setUrl(); renderWorkbench();
});
copy.addEventListener('click', async () => {
  const text = currentPayload;
  try {
    await navigator.clipboard.writeText(text);
    if (text === currentPayload) copyStatus.textContent = 'Payload copied.';
  } catch {
    if (text !== currentPayload) return;
    const selection = getSelection();
    if (selection) {
      const range = document.createRange(); range.selectNodeContents(payload);
      selection.removeAllRanges(); selection.addRange(range);
      copyStatus.textContent = 'Payload selected. Use your device’s copy command.';
    } else copyStatus.textContent = 'Couldn’t access the clipboard. Use Download instead.';
  }
});
download.addEventListener('click', () => {
  const type = view.format === 'xml' ? 'application/xml' : 'application/json';
  const url = URL.createObjectURL(new Blob([currentPayload], { type: `${type};charset=utf-8` }));
  const link = make('a'); link.href = url; link.download = fileName; link.hidden = true;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
});
window.addEventListener('popstate', () => {
  if (!editions.length) return;
  view = deriveView(location.search, editions);
  setFilterControls(); renderCatalog(); renderWorkbench();
});

async function loadCatalog() {
  retry.disabled = true;
  byId('load-error').hidden = true;
  results.textContent = 'Loading edition data…';
  try {
    const url = new URL('./data/editions.json', import.meta.url);
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error('The published catalog is not available.');
    editions = validateCatalog(await response.json());
    byCode = new Map(editions.map((e) => [e.id, e]));
    view = deriveView(location.search, editions);
    genre.replaceChildren(new Option('All genres', 'all'), ...GENRES.map((name) => new Option(name, name)));
    editionPicker.replaceChildren(...editions.map((e) => new Option(`${e.id} · ${e.title}`, e.id)));
    for (const [id, value] of [['edition-total', editions.length], ['imprint-total', new Set(editions.map((e) => e.imprint)).size]]) {
      byId(id).textContent = String(value).padStart(2, '0');
    }
    filterForm.hidden = byId('bench-controls').hidden = byId('format-switch').hidden = false;
    download.disabled = copy.disabled = false;
    setFilterControls(); renderCatalog(); renderWorkbench();
  } catch {
    results.textContent = 'Catalog unavailable.';
    byId('load-error').hidden = false;
    payload.textContent = 'Live preview unavailable. Release file links are still offered.';
  } finally {
    retry.disabled = false;
  }
}
retry.addEventListener('click', loadCatalog);
loadCatalog();
