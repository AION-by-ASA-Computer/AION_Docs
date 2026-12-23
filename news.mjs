// Product news of the AION products → static pages on docs.aion-asa.com/news/ (Italian) and /news/en/ (English).
//
// Source: news/<product>/<version>.md with a frontmatter header, plus an optional translation
// news/<product>/<version>.en.md (title, summary, body; everything else comes from the Italian file):
//   product: hub            (key in news/products.json)
//   kind: release           (release | new-product | product | new-model | model | update | notice)
//   version: 0.7.2          (optional for news that are not a release)
//   title: "Short title"
//   date: 2026-12-12
//   status: published       (only "published" goes online; "draft" is a draft)
//   summary: "One or two sentences."
//
// NEWS_INCLUDE_DRAFTS=1 also builds drafts (local preview only).

import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import { LANGS, UI, esc, parseFrontmatter, fmtDate, href, writeOut, shell, rss, rssIcon, subscribeBox, sitemap } from './site.mjs';

// "model" and "product" are the names used by the Control Plane for new models / new products
const KINDS = {
  release: { it: 'Rilascio', en: 'Release' },
  'new-product': { it: 'Nuovo prodotto', en: 'New product' },
  product: { it: 'Nuovo prodotto', en: 'New product' },
  'new-model': { it: 'Nuovo modello', en: 'New model' },
  model: { it: 'Nuovo modello', en: 'New model' },
  update: { it: 'Aggiornamento', en: 'Update' },
  notice: { it: 'Avviso', en: 'Notice' },
};

const TEXT = {
  it: { title: 'Novità', lead: 'Rilasci, aggiornamenti, nuovi prodotti e nuovi modelli AION.', full: 'Tutte le modifiche di questa versione' },
  en: { title: 'News', lead: 'AION releases, updates, new products and new models.', full: 'All changes in this version' },
};

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith('.md') ? [p] : [];
  });
}

const render = (md) => marked.parse(md.trim(), { async: false });

/** Reads the news, drops drafts and fails the build on entries with missing data. */
export function loadNews(root, { includeDrafts = false } = {}) {
  const prodFile = path.join(root, 'news', 'products.json');
  const products = fs.existsSync(prodFile) ? JSON.parse(fs.readFileSync(prodFile, 'utf8')) : {};
  const items = [];
  for (const file of walk(path.join(root, 'news'))) {
    if (file.endsWith('.en.md')) continue; // read together with its Italian file
    const { meta, body } = parseFrontmatter(fs.readFileSync(file, 'utf8'));
    const rel = path.relative(path.join(root, 'news'), file);
    if (meta.status !== 'published' && !(includeDrafts && meta.status === 'draft')) continue;
    for (const k of ['product', 'title', 'date']) {
      if (!meta[k]) throw new Error(`${rel}: manca "${k}" nell'intestazione`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`${rel}: "date" deve essere AAAA-MM-GG`);
    if (!products[meta.product]) throw new Error(`${rel}: prodotto "${meta.product}" non presente in news/products.json`);
    const slug = (meta.version || path.basename(file, '.md')).replace(/[^\w.-]/g, '-');
    const text = { it: { title: meta.title, summary: meta.summary || '', html: render(body) } };
    const enFile = file.replace(/\.md$/, '.en.md');
    if (fs.existsSync(enFile)) {
      const en = parseFrontmatter(fs.readFileSync(enFile, 'utf8'));
      text.en = { title: en.meta.title || meta.title, summary: en.meta.summary || '', html: render(en.body) };
    }
    items.push({ ...meta, slug, text, kind: KINDS[meta.kind] ? meta.kind : 'release', draft: meta.status !== 'published' });
  }
  const seen = new Set();
  for (const n of items) {
    const key = `${n.product}/${n.slug}`;
    if (seen.has(key)) throw new Error(`Notizia duplicata: ${key}`);
    seen.add(key);
  }
  items.sort((a, b) => b.date.localeCompare(a.date) || (b.version || '').localeCompare(a.version || '', undefined, { numeric: true }));
  return { items, products };
}

/**
 * Writes every news page and feed.
 * `changelogUrl(product, version, lang)` returns the changelog anchor of a release, or '' if there is none.
 */
export function buildNews({ root, dist, siteUrl, template, subscribeUrl, includeDrafts = false, sections = ['news'], changelogUrl = () => '', data }) {
  const { items, products } = data || loadNews(root, { includeDrafts });
  if (!items.length) {
    console.log('\nNovità: nessuna notizia pubblicata, salto /news/');
    return { urls: [], count: 0 };
  }

  const urls = [];
  const same = (rest) => Object.fromEntries(LANGS.map((l) => [l, href('news', l, rest)]));
  const prodText = (p, lang) => (lang === 'en' && p.description_en) || p.description || '';

  for (const lang of LANGS) {
    const t = UI[lang];
    const tx = TEXT[lang];
    // Italian is the fallback when a translation is missing
    const local = (n) => ({ ...n, ...(n.text[lang] || n.text.it), untranslated: !n.text[lang], url: href('news', lang, `${n.product}/${n.slug}/`) });
    const list = items.map(local);
    const page = (opts) => shell({ template, siteUrl, lang, section: 'news', sections, ...opts });
    const feedItems = (entries) =>
      entries.map((n) => ({
        ...n,
        title: `${products[n.product].name}${n.version ? ' ' + n.version : ''}: ${n.title}`,
        category: products[n.product].name,
      }));

    const entry = (n) => `          <li class="entry">
            <div class="meta">
              <span class="tag">${esc(KINDS[n.kind][lang])}</span>
              <span>${esc(products[n.product].name)}</span>
              ${n.version ? `<span class="ver">${esc(n.version)}</span>` : ''}
              <time datetime="${esc(n.date)}">${esc(fmtDate(n.date, lang))}</time>
              ${n.draft ? `<span class="draft-flag">${t.draft}</span>` : ''}
            </div>
            <h2><a href="${esc(n.url)}">${esc(n.title)}</a></h2>
            ${n.summary ? `<p>${esc(n.summary)}</p>` : ''}
          </li>`;

    const listing = (entries, key) => {
      const chips = [
        `<a class="chip" href="${href('news', lang)}"${!key ? ' aria-current="page"' : ''}>${t.all}</a>`,
        ...Object.entries(products)
          .filter(([k]) => items.some((n) => n.product === k))
          .map(([k, p]) => `<a class="chip" href="${href('news', lang, `${k}/`)}"${key === k ? ' aria-current="page"' : ''}>${esc(p.name)}</a>`),
      ].join('\n          ');
      return `      <section class="news-hero"><div class="wrap">
        <span class="eyebrow">${tx.title}</span>
        <h1>${key ? esc(products[key].name) + ' · ' : ''}${tx.title}</h1>
        <p class="lead">${esc(key ? prodText(products[key], lang) : tx.lead)}</p>
        <a class="rss" href="${href('news', lang, key ? `${key}/feed.xml` : 'feed.xml')}">${rssIcon} ${t.rss}</a>
        <div class="chips">
          ${chips}
        </div>
      </div></section>
      <section><div class="wrap">
        <ul class="feed">
${entries.map(entry).join('\n')}
        </ul>
${subscribeBox(subscribeUrl, lang)}
      </div></section>`;
    };

    const index = (key, entries) => {
      const rest = key ? `${key}/` : '';
      const name = key ? products[key].name : 'AION';
      writeOut(dist, href('news', lang, rest), page({
        title: `${name} · ${tx.title} · AION Documentation`,
        description: key ? prodText(products[key], lang) : tx.lead,
        alternates: same(rest),
        body: listing(entries, key),
        feed: { title: `${name} · ${tx.title}`, href: href('news', lang, `${rest}feed.xml`) },
      }));
      writeOut(dist, href('news', lang, `${rest}feed.xml`), rss({
        title: `${name} · ${tx.title}`, link: href('news', lang, rest), description: tx.lead, lang, items: feedItems(entries), siteUrl,
      }));
      urls.push(href('news', lang, rest));
    };

    index(null, list);
    for (const key of Object.keys(products)) {
      const own = list.filter((n) => n.product === key);
      if (own.length) index(key, own);
    }

    for (const n of list) {
      const prod = products[n.product];
      const full = n.kind === 'release' && n.version ? changelogUrl(n.product, n.version, lang) : '';
      writeOut(dist, n.url, page({
        title: `${n.title} · ${prod.name} · AION Documentation`,
        description: n.summary || n.title,
        alternates: same(`${n.product}/${n.slug}/`),
        robots: n.draft ? '<meta name="robots" content="noindex">' : '',
        body: `      <section><div class="wrap"><article class="article">
        <div class="crumbs"><a href="${href('news', lang)}">${tx.title}</a> › <a href="${href('news', lang, `${n.product}/`)}">${esc(prod.name)}</a></div>
        <div class="meta">
          <span class="tag">${esc(KINDS[n.kind][lang])}</span>
          ${n.version ? `<span class="ver">${esc(prod.name)} ${esc(n.version)}</span>` : `<span>${esc(prod.name)}</span>`}
          <time datetime="${esc(n.date)}">${esc(fmtDate(n.date, lang))}</time>
          ${n.draft ? `<span class="draft-flag">${t.draft}</span>` : ''}
        </div>
        <h1>${esc(n.title)}</h1>
        ${n.summary ? `<p class="summary">${esc(n.summary)}</p>` : ''}
        ${n.untranslated ? `<p class="note">${t.fallback}</p>` : ''}
        <div class="prose"${n.untranslated ? ' lang="it"' : ''}>
${n.html}
${full ? `<p><a href="${esc(full)}">${tx.full} →</a></p>` : ''}
        </div>
${subscribeBox(subscribeUrl, lang)}
      </article></div></section>`,
      }));
      urls.push(n.url);
    }
  }

  writeOut(dist, '/news/sitemap.xml', sitemap(urls, siteUrl));
  console.log(`\nNovità: ${items.length} notizie → /news/ (${urls.length} pagine)`);
  return { urls, count: items.length };
}
