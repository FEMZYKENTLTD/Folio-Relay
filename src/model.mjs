export const XML_NAMESPACE = 'urn:example:folio-relay:editions:v1';
export const GENRES = Object.freeze(['Design', 'Essays', 'Fiction', 'Nature']);
export const STOCK = Object.freeze(['all', 'in', 'out']);
export const SORT = Object.freeze(['curated', 'title', 'newest']);
const COVERS = ['plum', 'clay', 'moss', 'frost', 'sand', 'dusk'];
const FORMATS = ['Clothbound', 'Paperback'];
const VERSION = 1;
const keys = ['id', 'title', 'creator', 'imprint', 'year', 'pages', 'genre', 'format',
  'available', 'cover', 'summary'];
const textTags = ['title', 'creator', 'imprint', 'year', 'pages', 'genre', 'format', 'cover', 'summary'];
const idPattern = /^FR-[0-9]{3}$/;
const hasShape = (value, names) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === names.length && names.every((key) => Object.hasOwn(value, key));

// Reject data that cannot round-trip through both formats; keep strings single-line.
function validText(value, length) {
  return typeof value === 'string' && value.trim() === value && value.length > 0 &&
    value.length <= length && !/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u.test(value);
}
const integerIn = (value, min, max) => Number.isInteger(value) && min <= value && value <= max;

export function validateCatalog(document) {
  if (!hasShape(document, ['schemaVersion', 'editions']) || document.schemaVersion !== VERSION ||
    !Array.isArray(document.editions) || !integerIn(document.editions.length, 1, 200)) {
    throw new TypeError('Expected a version 1 edition catalog with 1–200 records.');
  }
  const identifiers = new Set();
  return document.editions.map((edition) => {
    if (!hasShape(edition, keys) || typeof edition.id !== 'string' || edition.id.length !== 6 || !idPattern.test(edition.id) ||
      identifiers.has(edition.id) || !validText(edition.title, 96) ||
      !validText(edition.creator, 72) || !validText(edition.imprint, 72) ||
      !integerIn(edition.year, 1450, 2100) || !integerIn(edition.pages, 1, 9999) ||
      !GENRES.includes(edition.genre) || !FORMATS.includes(edition.format) ||
      typeof edition.available !== 'boolean' || !COVERS.includes(edition.cover) ||
      !validText(edition.summary, 360)) {
      throw new TypeError('The edition catalog does not match the interchange contract.');
    }
    identifiers.add(edition.id);
    return Object.freeze(Object.fromEntries(keys.map((key) => [key, edition[key]])));
  });
}

function searchable(value) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('en');
}
const titleOrder = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

export function selectEditions(editions, { q = '', genre = 'all', stock = 'all', sort = 'curated' } = {}) {
  const words = searchable(q).split(/\s+/).filter(Boolean);
  const matches = editions.filter((e) => {
    const text = searchable(`${e.title} ${e.creator} ${e.imprint}`);
    return words.every((word) => text.includes(word)) && (genre === 'all' || genre === e.genre) &&
      (stock === 'all' || (stock === 'in') === e.available);
  });
  if (sort === 'title') matches.sort((a, b) => titleOrder.compare(a.title, b.title));
  if (sort === 'newest') matches.sort((a, b) => b.year - a.year || titleOrder.compare(a.title, b.title));
  return matches;
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const xmlText = (value) => String(value).replace(/[&<>"']/g, (character) => entities[character]);

// Use the same serializer in the browser and release build; only values are escaped.
export function formatPayload(editions, format) {
  if (format === 'json') return JSON.stringify({ schemaVersion: VERSION, editions }, null, 2) + '\n';
  if (format !== 'xml') throw new TypeError('Unknown payload format.');
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>',
    `<editions xmlns="${XML_NAMESPACE}" version="1">`];
  for (const edition of editions) {
    lines.push(`  <edition code="${xmlText(edition.id)}" available="${edition.available}">`);
    for (const name of textTags) lines.push(`    <${name}>${xmlText(edition[name])}</${name}>`);
    lines.push('  </edition>');
  }
  lines.push('</editions>', '');
  return lines.join('\n');
}

export function deriveView(search, editions) {
  const p = new URLSearchParams(search);
  const pick = (name, values, otherwise) => values.includes(p.get(name)) ? p.get(name) : otherwise;
  return {
    q: (p.get('q') ?? '').trim().slice(0, 80),
    genre: pick('genre', GENRES, 'all'), stock: pick('stock', STOCK, 'all'),
    sort: pick('sort', SORT, 'curated'), id: pick('edition', editions.map((e) => e.id), editions[0].id),
    format: pick('format', ['json', 'xml'], 'json'), scope: pick('scope', ['record', 'full'], 'record'),
  };
}
