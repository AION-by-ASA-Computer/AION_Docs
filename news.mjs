// Novità e changelog dei prodotti AION → pagine statiche su docs.aion-asa.com/news/
//
// Sorgente: news/<prodotto>/<versione>.md con un'intestazione (frontmatter):
//   product: hub            (chiave in news/products.json)
//   kind: release           (release | new-product | new-model | update | notice)
//   version: 0.7.2          (facoltativa per le notizie che non sono un rilascio)
//   title: "Titolo breve"
//   date: 2026-12-12
//   status: published       (solo "published" va online; "draft" è una bozza)
//   summary: "Una o due frasi."
//
// Genera: /news/ (tutte), /news/<prodotto>/ (elenco), /news/<prodotto>/<versione>/ (notizia),
//         /news/feed.xml e /news/<prodotto>/feed.xml (RSS), /news/sitemap.xml
//
// NEWS_INCLUDE_DRAFTS=1 include anche le bozze (solo per l'anteprima in locale).

import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const KINDS = {
  release: 'Rilascio',
  'new-product': 'Nuovo prodotto',
  'new-model': 'Nuovo modello',
  update: 'Aggiornamento',
  notice: 'Avviso',
};

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Intestazione semplice "chiave: valore" (valori tra virgolette consentiti)
export function parseFrontmatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: src };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1).replace(/\\"/g, '"');
    }
    meta[kv[1]] = v;
  }
  return { meta, body: m[2] };
}

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith('.md') ? [p] : [];
  });
}

const fmtDate = (iso) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// Carica le notizie, scarta le bozze e quelle con dati mancanti
export function loadNews(root, { includeDrafts = false } = {}) {
  const prodFile = path.join(root, 'news', 'products.json');
  const products = fs.existsSync(prodFile) ? JSON.parse(fs.readFileSync(prodFile, 'utf8')) : {};
  const items = [];
  for (const file of walk(path.join(root, 'news'))) {
    const { meta, body } = parseFrontmatter(fs.readFileSync(file, 'utf8'));
    const rel = path.relative(path.join(root, 'news'), file);
    if (meta.status !== 'published' && !(includeDrafts && meta.status === 'draft')) continue;
    for (const k of ['product', 'title', 'date']) {
      if (!meta[k]) throw new Error(`${rel}: manca "${k}" nell'intestazione`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`${rel}: "date" deve essere AAAA-MM-GG`);
    if (!products[meta.product]) throw new Error(`${rel}: prodotto "${meta.product}" non presente in news/products.json`);
    const slug = (meta.version || path.basename(file, '.md')).replace(/[^\w.-]/g, '-');
    items.push({
      ...meta,
      slug,
      kind: KINDS[meta.kind] ? meta.kind : 'release',
      draft: meta.status !== 'published',
      html: marked.parse(body.trim(), { async: false }),
      url: `/news/${meta.product}/${slug}/`,
    });
  }
  const seen = new Set();
  for (const n of items) {
    if (seen.has(n.url)) throw new Error(`Notizia duplicata: ${n.url}`);
    seen.add(n.url);
  }
  items.sort((a, b) => b.date.localeCompare(a.date) || (b.version || '').localeCompare(a.version || '', undefined, { numeric: true }));
  return { items, products };
}

const CSS = `
    .news-hero { padding: 56px 0 18px; }
    .news-hero h1 { margin: 12px 0 10px; text-align: left; max-width: none; font-size: clamp(2rem, 4vw, 3rem); }
    .news-hero .lead { margin: 0; max-width: 680px; }
    .rss { display: inline-flex; align-items: center; gap: 8px; margin-top: 18px; font-size: .88rem; color: var(--muted); text-decoration: none; border: 1px solid var(--border-strong); border-radius: 999px; padding: 7px 14px; }
    .rss:hover { color: #fff; border-color: var(--red); }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 26px 0 8px; }
    .chip { text-decoration: none; font-size: .88rem; color: var(--muted); border: 1px solid var(--border); border-radius: 999px; padding: 7px 15px; background: var(--panel); transition: color .2s, border-color .2s; }
    .chip:hover { color: #fff; border-color: var(--border-strong); }
    .chip[aria-current="page"] { color: #fff; border-color: var(--red); background: var(--red-soft); }
    .feed { list-style: none; margin: 18px 0 64px; padding: 0; display: grid; gap: 14px; }
    .entry { background: var(--panel); border: 1px solid var(--border); border-radius: 14px; padding: 24px 26px; position: relative; transition: border-color .2s, transform .2s; }
    .entry:hover { border-color: rgba(220, 38, 38, .55); transform: translateY(-2px); }
    .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-family: var(--mono); font-size: .76rem; letter-spacing: .04em; color: var(--faint); }
    .tag { color: var(--red); text-transform: uppercase; letter-spacing: .12em; }
    .ver { color: var(--soft); background: var(--panel-2); border: 1px solid var(--border); border-radius: 6px; padding: 1px 8px; }
    .draft-flag { color: #facc15; border: 1px dashed #facc15; border-radius: 6px; padding: 1px 8px; }
    .entry h2 { margin: 10px 0 8px; font-family: var(--display); font-size: 1.4rem; line-height: 1.2; letter-spacing: -0.02em; }
    .entry h2 a { text-decoration: none; }
    .entry h2 a::after { content: ""; position: absolute; inset: 0; border-radius: 14px; }
    .entry p { margin: 0; color: var(--muted); }
    .article { max-width: 760px; padding: 48px 0 72px; }
    .crumbs { font-size: .88rem; color: var(--faint); margin-bottom: 18px; }
    .crumbs a { color: var(--muted); text-decoration: none; }
    .crumbs a:hover { color: #fff; }
    .article h1 { text-align: left; margin: 14px 0 12px; max-width: none; font-size: clamp(1.9rem, 4vw, 2.7rem); }
    .article .summary { font-size: 1.12rem; color: var(--muted); margin: 0 0 8px; }
    .prose { margin-top: 28px; color: var(--soft); font-size: 1.02rem; }
    .prose h2 { font-family: var(--display); font-size: 1.45rem; margin: 2.2em 0 .6em; letter-spacing: -0.02em; color: #fff; }
    .prose h3 { font-family: var(--display); font-size: 1.15rem; margin: 1.8em 0 .5em; color: #fff; }
    .prose p, .prose ul, .prose ol { margin: 0 0 1em; }
    .prose li { margin: .35em 0; }
    .prose a { color: #f87171; }
    .prose strong { color: #fff; }
    .prose code { font-family: var(--mono); font-size: .88em; background: var(--panel-2); border: 1px solid var(--border); border-radius: 6px; padding: 1px 6px; }
    .prose pre { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; overflow-x: auto; }
    .prose pre code { background: none; border: 0; padding: 0; }
    .prose table { border-collapse: collapse; width: 100%; margin: 0 0 1em; font-size: .94rem; }
    .prose th, .prose td { border: 1px solid var(--border); padding: 8px 12px; text-align: left; }
    .prose th { background: var(--panel-2); color: #fff; }
    .empty { color: var(--muted); padding: 48px 0 80px; }
    .subscribe { margin-top: 44px; padding: 22px 24px; border: 1px solid rgba(220, 38, 38, .35); background: var(--red-soft); border-radius: 14px; display: flex; flex-wrap: wrap; gap: 14px; align-items: center; justify-content: space-between; }
    .subscribe p { margin: 0; color: var(--soft); }
    .subscribe a { text-decoration: none; background: var(--red); color: #fff; padding: 10px 20px; border-radius: 10px; font-weight: 600; }
    .subscribe a:hover { background: var(--red-hover); }
`;

const rssIcon =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>';

export function buildNews({ root, dist, siteUrl, template, subscribeUrl, includeDrafts = false }) {
  const { items, products } = loadNews(root, { includeDrafts });
  if (!items.length) {
    console.log('\nNovità: nessuna notizia pubblicata, salto /news/');
    return { urls: [], count: 0 };
  }

  const styleBlock = template.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
  const year = new Date().getFullYear();

  const page = ({ title, description, canonical, body, feed, robots = '' }) => `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  ${robots}
  <link rel="canonical" href="${esc(siteUrl + canonical)}">
  <meta name="theme-color" content="#000000">
  <link rel="icon" href="/img/favicon.png">
  <link rel="alternate" type="application/rss+xml" title="AION News" href="/news/feed.xml">
  ${feed ? `<link rel="alternate" type="application/rss+xml" title="${esc(feed.title)}" href="${esc(feed.href)}">` : ''}
  <link rel="preload" href="/fonts/space-grotesk-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/geist-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
  <style>${styleBlock}${CSS}</style>
</head>
<body>
  <div class="bg"></div>
  <div class="page">
    <header class="nav">
      <div class="wrap">
        <a class="brand" href="/" aria-label="AION Documentation, home">
          <img src="/img/aion-logo-dark.svg" alt="AION" width="83" height="28">
          <span class="sep"></span>
          <span class="name">Documentation</span>
        </a>
        <nav class="nav-links">
          <a class="hide-sm" href="/#products">Products</a>
          <a href="/news/" aria-current="page" style="color:#fff">News</a>
          <a href="https://aion-asa.com" target="_blank" rel="noopener">aion-asa.com</a>
        </nav>
      </div>
    </header>
    <main>
${body}
    </main>
    <footer>
      <div class="wrap">
        <a class="f-brand" href="/" aria-label="Documentation home"><img src="/img/aion-logo-dark.svg" alt="AION" width="59" height="20"> Documentation</a>
        <div>© ${year} AION by ASA Computer Srl · <a href="https://aion-asa.com" target="_blank" rel="noopener">aion-asa.com</a></div>
      </div>
    </footer>
  </div>
</body>
</html>
`;

  const write = (rel, content) => {
    const f = path.join(dist, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, content);
  };

  const entry = (n) => `          <li class="entry">
            <div class="meta">
              <span class="tag">${esc(KINDS[n.kind])}</span>
              <span>${esc(products[n.product].name)}</span>
              ${n.version ? `<span class="ver">${esc(n.version)}</span>` : ''}
              <time datetime="${esc(n.date)}">${esc(fmtDate(n.date))}</time>
              ${n.draft ? '<span class="draft-flag">BOZZA</span>' : ''}
            </div>
            <h2><a href="${esc(n.url)}">${esc(n.title)}</a></h2>
            ${n.summary ? `<p>${esc(n.summary)}</p>` : ''}
          </li>`;

  const subscribe = subscribeUrl
    ? `        <div class="subscribe"><p>Vuoi ricevere le novità via email? Scegli i prodotti che ti interessano.</p><a href="${esc(subscribeUrl)}">Iscriviti alla newsletter</a></div>`
    : '';

  const listing = (list, productKey) => {
    const chips = [
      `<a class="chip" href="/news/"${!productKey ? ' aria-current="page"' : ''}>Tutte</a>`,
      ...Object.entries(products)
        .filter(([k]) => items.some((n) => n.product === k))
        .map(([k, p]) => `<a class="chip" href="/news/${k}/"${productKey === k ? ' aria-current="page"' : ''}>${esc(p.name)}</a>`),
    ].join('\n          ');
    const name = productKey ? products[productKey].name : 'AION';
    return `      <section class="news-hero"><div class="wrap">
        <span class="eyebrow">Novità e changelog</span>
        <h1>${productKey ? esc(name) + ' · ' : ''}Novità</h1>
        <p class="lead">${productKey ? esc(products[productKey].description || '') : 'Rilasci, aggiornamenti, nuovi prodotti e nuovi modelli AION.'}</p>
        <a class="rss" href="${productKey ? `/news/${productKey}/feed.xml` : '/news/feed.xml'}">${rssIcon} Feed RSS</a>
        <div class="chips">
          ${chips}
        </div>
      </div></section>
      <section><div class="wrap">
        <ul class="feed">
${list.map(entry).join('\n')}
        </ul>
${subscribe}
      </div></section>`;
  };

  write(
    'news/index.html',
    page({
      title: 'Novità e changelog · AION Documentation',
      description: 'Rilasci, aggiornamenti, nuovi prodotti e nuovi modelli AION.',
      canonical: '/news/',
      body: listing(items, null),
    })
  );

  const urls = ['/news/'];
  for (const [key, prod] of Object.entries(products)) {
    const list = items.filter((n) => n.product === key);
    if (!list.length) continue;
    write(
      `news/${key}/index.html`,
      page({
        title: `${prod.name} · Novità e changelog · AION Documentation`,
        description: `Rilasci e aggiornamenti di ${prod.name}.`,
        canonical: `/news/${key}/`,
        body: listing(list, key),
        feed: { title: `${prod.name} · Novità`, href: `/news/${key}/feed.xml` },
      })
    );
    urls.push(`/news/${key}/`);
    write(`news/${key}/feed.xml`, rss(`${prod.name} · Novità`, `/news/${key}/`, list, siteUrl, products));
  }

  for (const n of items) {
    const prod = products[n.product];
    write(
      `news/${n.product}/${n.slug}/index.html`,
      page({
        title: `${n.title} · ${prod.name} · AION Documentation`,
        description: n.summary || n.title,
        canonical: n.url,
        robots: n.draft ? '<meta name="robots" content="noindex">' : '',
        body: `      <section><div class="wrap"><article class="article">
        <div class="crumbs"><a href="/news/">Novità</a> › <a href="/news/${esc(n.product)}/">${esc(prod.name)}</a></div>
        <div class="meta">
          <span class="tag">${esc(KINDS[n.kind])}</span>
          ${n.version ? `<span class="ver">${esc(prod.name)} ${esc(n.version)}</span>` : `<span>${esc(prod.name)}</span>`}
          <time datetime="${esc(n.date)}">${esc(fmtDate(n.date))}</time>
          ${n.draft ? '<span class="draft-flag">BOZZA</span>' : ''}
        </div>
        <h1>${esc(n.title)}</h1>
        ${n.summary ? `<p class="summary">${esc(n.summary)}</p>` : ''}
        <div class="prose">
${n.html}
        </div>
${subscribe}
      </article></div></section>`,
      })
    );
    urls.push(n.url);
  }

  write('news/feed.xml', rss('AION · Novità', '/news/', items, siteUrl, products));

  const sm = urls.map((u) => `  <url><loc>${siteUrl}${u}</loc></url>`).join('\n');
  write('news/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sm}\n</urlset>\n`);

  console.log(`\nNovità: ${items.length} notizie → /news/ (${urls.length} pagine)`);
  return { urls, count: items.length };
}

function rss(title, link, list, siteUrl, products) {
  const recent = list.slice(0, 30);
  const last = recent[0]?.date;
  const itemsXml = recent
    .map((n) => {
      const url = siteUrl + n.url;
      const label = `${products[n.product].name}${n.version ? ' ' + n.version : ''}`;
      return `    <item>
      <title>${esc(`${label}: ${n.title}`)}</title>
      <link>${esc(url)}</link>
      <guid isPermaLink="true">${esc(url)}</guid>
      <pubDate>${new Date(n.date + 'T08:00:00Z').toUTCString()}</pubDate>
      <category>${esc(products[n.product].name)}</category>
      <description>${esc(n.summary || n.title)}</description>
      <content:encoded><![CDATA[${n.html.replace(/]]>/g, ']]]]><![CDATA[>')}]]></content:encoded>
    </item>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${esc(title)}</title>
    <link>${esc(siteUrl + link)}</link>
    <atom:link href="${esc(siteUrl + link + 'feed.xml')}" rel="self" type="application/rss+xml"/>
    <description>Rilasci, aggiornamenti, nuovi prodotti e nuovi modelli AION.</description>
    <language>it</language>
    ${last ? `<lastBuildDate>${new Date(last + 'T08:00:00Z').toUTCString()}</lastBuildDate>` : ''}
${itemsXml}
  </channel>
</rss>
`;
}
