// Shared building blocks for the static "News" and "Changelog" sections of docs.aion-asa.com:
// languages, frontmatter parsing, the page shell with the IT/EN switch, and the RSS writer.
// Used by news.mjs and changelog.mjs.
//
// Italian is the primary language (served at the section root); English lives under <section>/en/.

import fs from 'node:fs';
import path from 'node:path';

export const LANGS = ['it', 'en'];

/** URL of a page inside a section ("news" | "changelog") for a language. */
export const href = (section, lang, rest = '') => `/${section}/${lang === 'it' ? '' : `${lang}/`}${rest}`;

export const UI = {
  it: {
    locale: 'it-IT',
    news: 'News',
    changelog: 'Changelog',
    products: 'Prodotti',
    all: 'Tutte',
    draft: 'BOZZA',
    rss: 'Feed RSS',
    subscribe: 'Vuoi ricevere le novità via email? Scegli i prodotti che ti interessano.',
    subscribeCta: 'Iscriviti alla newsletter',
    fallback: '',
  },
  en: {
    locale: 'en-GB',
    news: 'News',
    changelog: 'Changelog',
    products: 'Products',
    all: 'All',
    draft: 'DRAFT',
    rss: 'RSS feed',
    subscribe: 'Get product news by email: pick the products you care about.',
    subscribeCta: 'Subscribe to the newsletter',
    fallback: 'This entry has not been translated yet: it is shown in Italian.',
  },
};

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Minimal "key: value" frontmatter (quoted values allowed). */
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

export const fmtDate = (iso, lang) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString(UI[lang].locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Writes a file under dist/, creating parent folders. `urlPath` ending in "/" means index.html. */
export function writeOut(dist, urlPath, content) {
  const rel = urlPath.replace(/^\//, '');
  const f = path.join(dist, rel.endsWith('/') ? `${rel}index.html` : rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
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
    .note { margin: 16px 0 0; font-size: .9rem; color: var(--faint); font-style: italic; }
    .lang { display: inline-flex; gap: 2px; margin-left: 6px; border: 1px solid var(--border-strong); border-radius: 999px; padding: 2px; }
    .nav-links .lang a { padding: 2px 10px; border-radius: 999px; font-family: var(--mono); font-size: .75rem; }
    .nav-links .lang a[aria-current="true"] { background: var(--red); color: #fff; }
    .releases { max-width: 760px; margin: 18px 0 64px; }
    .release { border-top: 1px solid var(--border); padding: 30px 0 8px; scroll-margin-top: 80px; }
    .release > h2 { margin: 10px 0 8px; font-family: var(--display); font-size: 1.5rem; letter-spacing: -0.02em; }
    .release > h2 a { text-decoration: none; }
    .release .prose { margin-top: 14px; }
    .release details { margin: 0 0 18px; }
    .release summary { cursor: pointer; color: var(--muted); }
    .release summary:hover { color: #fff; }
    .subscribe { margin-top: 44px; padding: 22px 24px; border: 1px solid rgba(220, 38, 38, .35); background: var(--red-soft); border-radius: 14px; display: flex; flex-wrap: wrap; gap: 14px; align-items: center; justify-content: space-between; }
    .subscribe p { margin: 0; color: var(--soft); }
    .subscribe a { text-decoration: none; background: var(--red); color: #fff; padding: 10px 20px; border-radius: 10px; font-weight: 600; }
    .subscribe a:hover { background: var(--red-hover); }
`;

export const rssIcon =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>';

export const subscribeBox = (url, lang) =>
  url ? `        <div class="subscribe"><p>${esc(UI[lang].subscribe)}</p><a href="${esc(url)}">${esc(UI[lang].subscribeCta)}</a></div>` : '';

/**
 * Full HTML page. `template` is the built landing page: only its <style> block is reused.
 * `alternates` maps each language to the URL of the same page, used by the IT/EN switch.
 */
export function shell({ template, siteUrl, lang, section, title, description, alternates, body, feed, robots = '', sections }) {
  const t = UI[lang];
  const styleBlock = template.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
  const link = (key) =>
    sections.includes(key)
      ? `          <a href="${href(key, lang)}"${key === section ? ' aria-current="page" style="color:#fff"' : ''}>${esc(t[key])}</a>\n`
      : '';
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  ${robots}
  <link rel="canonical" href="${esc(siteUrl + alternates[lang])}">
${LANGS.map((l) => `  <link rel="alternate" hreflang="${l}" href="${esc(siteUrl + alternates[l])}">`).join('\n')}
  <meta name="theme-color" content="#000000">
  <link rel="icon" href="/img/favicon.png">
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
          <a class="hide-sm" href="/#products">${esc(t.products)}</a>
${link('news')}${link('changelog')}          <span class="lang">${LANGS.map((l) => `<a href="${esc(alternates[l])}" hreflang="${l}"${l === lang ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`).join('')}</span>
        </nav>
      </div>
    </header>
    <main>
${body}
    </main>
    <footer>
      <div class="wrap">
        <a class="f-brand" href="/" aria-label="Documentation home"><img src="/img/aion-logo-dark.svg" alt="AION" width="59" height="20"> Documentation</a>
        <div>© ${new Date().getFullYear()} AION by ASA Computer Srl · <a href="https://aion-asa.com" target="_blank" rel="noopener">aion-asa.com</a></div>
      </div>
    </footer>
  </div>
</body>
</html>
`;
}

/** RSS 2.0 document. `items` are already localised: {title, url, date, category, summary, html}. */
export function rss({ title, link, description, lang, items, siteUrl }) {
  const recent = items.slice(0, 30);
  const last = recent[0]?.date;
  const itemsXml = recent
    .map((n) => {
      const url = siteUrl + n.url;
      return `    <item>
      <title>${esc(n.title)}</title>
      <link>${esc(url)}</link>
      <guid isPermaLink="true">${esc(url)}</guid>
      <pubDate>${new Date(n.date + 'T08:00:00Z').toUTCString()}</pubDate>
      <category>${esc(n.category)}</category>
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
    <description>${esc(description)}</description>
    <language>${lang}</language>
    ${last ? `<lastBuildDate>${new Date(last + 'T08:00:00Z').toUTCString()}</lastBuildDate>` : ''}
${itemsXml}
  </channel>
</rss>
`;
}

export const sitemap = (urls, siteUrl) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${siteUrl}${u}</loc></url>`)
    .join('\n')}\n</urlset>\n`;
