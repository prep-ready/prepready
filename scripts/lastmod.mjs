// Daty ostatniej zmiany (lastmod) do sitemapy.
//
// Google używa lastmod, żeby zdecydować, co warto odwiedzić ponownie. Działa to tylko wtedy,
// gdy data jest prawdziwa. Strona przebudowuje się co godzinę (workflow "Aktualizacja i publikacja"),
// więc data budowania oznaczałaby, że wszystkie 90 adresów zmienia się co godzinę: Google szybko
// przestaje takiej sitemapie wierzyć i ignoruje lastmod na całej domenie.
//
// Dlatego daty bierzemy ze źródeł, które naprawdę się zmieniają:
//   poradniki            -> "reviewed" z frontmattera (to samo, co pokazujemy jako "Ostatni przegląd")
//   aktualności          -> "updated", a gdy go nie ma, "pubDate"
//   mapa schronów        -> "sourceDate" z src/data/city-shelters.json (data wydania danych KG PSP)
//   strony z listami     -> data najnowszej pozycji na liście
// Adresy, dla których nie mamy uczciwej daty (o nas, reklama, strona główna), zostają bez lastmod.
// Sitemapa może mieć lastmod tylko przy części adresów, to jest zgodne ze standardem.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const GUIDES = { pl: '/pl/poradniki/', en: '/en/guides/' };
const TOPICS = { pl: '/pl/poradniki/temat/', en: '/en/guides/topic/' };
const NEWS = { pl: '/pl/aktualnosci/', en: '/en/news/' };
const SHELTERS = '/pl/mapa-schronow/';

/** Odczyt prostych pól skalarnych z frontmattera. Zagnieżdżone listy (sources, faq) są wcięte, więc nie wpadają tu przypadkiem. */
function frontmatter(file) {
  const raw = readFileSync(file, 'utf8');
  const block = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!block) return {};
  const out = {};
  for (const line of block[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):[ \t]*(.+?)[ \t]*$/);
    if (kv) out[kv[1]] = kv[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

function markdownFiles(dir) {
  if (!existsSync(dir)) return [];
  const found = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...markdownFiles(path));
    else if (name.endsWith('.md')) found.push(path);
  }
  return found;
}

/** Daty trzymamy jako YYYY-MM-DD: standard sitemap.org dopuszcza sam dzień, a nie udajemy precyzji co do sekundy. */
const day = (value) => {
  const d = new Date(value);
  return Number.isNaN(+d) ? null : d.toISOString().slice(0, 10);
};
const newer = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

export function lastmodMap(root = process.cwd()) {
  const map = new Map();
  const set = (path, date) => { if (date) map.set(path, newer(map.get(path), date)); };

  // Poradniki: data ostatniego przeglądu redakcyjnego, nie data publikacji.
  const newestGuide = {};
  for (const file of markdownFiles(join(root, 'src/content/articles'))) {
    const fm = frontmatter(file);
    if (fm.draft === 'true') continue;
    const lang = fm.lang === 'en' ? 'en' : 'pl';
    const slug = file.split('/').pop().replace(/\.md$/, '');
    const date = newer(day(fm.reviewed), day(fm.pubDate));
    set(GUIDES[lang] + slug + '/', date);
    if (fm.cluster) set(TOPICS[lang] + fm.cluster + '/', date);
    newestGuide[lang] = newer(newestGuide[lang], date);
  }

  // Aktualności: data aktualizacji, a gdy jej nie ma, data publikacji.
  const newestNews = {};
  for (const file of markdownFiles(join(root, 'src/content/news'))) {
    const fm = frontmatter(file);
    if (fm.draft === 'true') continue;
    const lang = fm.lang === 'en' ? 'en' : 'pl';
    const slug = file.split('/').pop().replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
    const date = newer(day(fm.updated), day(fm.pubDate));
    set(NEWS[lang] + slug + '/', date);
    newestNews[lang] = newer(newestNews[lang], date);
  }

  // Strony z listami zmieniają się wtedy, gdy dochodzi do nich nowa pozycja.
  for (const lang of ['pl', 'en']) {
    set(GUIDES[lang], newestGuide[lang]);
    set(NEWS[lang], newestNews[lang]);
  }

  // Mapa schronów: data wydania danych KG PSP, wspólna dla wszystkich miast.
  // Plik powstaje na nowo przy każdym buildzie (krok "Mapa schronów — dane startowe" idzie przed "npm run build"),
  // więc w CI jest tu świeża data. Kopia w repozytorium bywa stara, bo tego pliku nie commitujemy.
  // Gdy pobranie danych PSP się nie uda, zostaje stara kopia zapasowa: wtedy lepiej nie podawać żadnej daty,
  // niż ogłosić w sitemapie, że strony nie zmieniły się od pół roku, gdy na żywo pokazują świeższe liczby.
  const sheltersFile = join(root, 'src/data/city-shelters.json');
  if (existsSync(sheltersFile)) {
    const data = JSON.parse(readFileSync(sheltersFile, 'utf8'));
    const date = day(data.sourceDate);
    const ageDays = date ? (Date.now() - Date.parse(date)) / 86_400_000 : Infinity;
    if (date && ageDays <= 60) {
      set(SHELTERS, date);
      for (const city of Object.keys(data.cities ?? {})) set(SHELTERS + city + '/', date);
    } else if (date) {
      console.warn('[lastmod] Dane PSP z ' + date + ' sa za stare (' + Math.round(ageDays) + ' dni), mapa schronow bez lastmod.');
    }
  }

  return map;
}

/** Zwraca funkcję "serialize" dla @astrojs/sitemap. */
export function withLastmod(root = process.cwd()) {
  const map = lastmodMap(root);
  return (item) => {
    const path = new URL(item.url).pathname;
    const date = map.get(path);
    if (date) item.lastmod = date;
    return item;
  };
}
