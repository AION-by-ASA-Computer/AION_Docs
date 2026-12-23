// Full changelog of every product → docs.aion-asa.com/changelog/ (Italian) and /changelog/en/ (English).
//
// Source: the release files of each product repository (the folder named by "releases" in products.json):
//   <X.Y.Z>.md / RELEASE_<X.Y.Z>_cpadmin.md       Italian (required)
//   <X.Y.Z>.en.md / RELEASE_<X.Y.Z>_cpadmin.en.md English (optional, Italian is shown otherwise)
//
// SECURITY: some product repositories are private and their release files also hold internal notes
// (hashes, internal registry, test reports). Only the intro and the sections listed in SECTIONS are
// published; every other section is dropped. A file without "date:" in its frontmatter is not
// released yet and is skipped entirely.

import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import { LANGS, UI, esc, parseFrontmatter, fmtDate, href, writeOut, shell, rss, rssIcon, subscribeBox, sitemap } from './site.mjs';

export const RELEASE_FILE = /^(?:RELEASE_)?(\d+\.\d+\.\d+)(?:_cpadmin)?(\.en)?\.md$/;

// Allow-list of publishable "## " headings per block
const SECTIONS = {
  highlights: /^(novit[àa]|highlights|changelog( \(breve\))?)$/i,
  upgrade: /^(aggiornamento|upgrading|upgrade_notice)$/i,
  changes: /^(tutte le modifiche|all changes)$/i,
};

const TEXT = {
  it: {
    title: 'Changelog', lead: 'Tutte le modifiche, versione per versione.', highlights: 'Novità', upgrade: 'Come aggiornare',
    changes: 'Tutte le modifiche', news: 'Leggi la notizia', latest: 'Ultima versione', versions: 'versioni',
    untitled: (v) => `Versione ${v}`,
  },
  en: {
    title: 'Changelog', lead: 'Every change, release by release.', highlights: 'Highlights', upgrade: 'Upgrading',
    changes: 'All changes', news: 'Read the announcement', latest: 'Latest version', versions: 'releases',
    untitled: (v) => `Version ${v}`,
  },
};

/** Splits one release file into its publishable parts. */
export function parseRelease(src) {
  const { meta, body } = parseFrontmatter(src);
  const lines = body.split(/\r?\n/);
  const h1 = lines.find((l) => l.startsWith('# ')) || '';
  const sep = h1.match(/\s[·—-]\s(.+)$/);
  const title = sep && !/cpadmin\s*\/\s*harbor/i.test(sep[1]) ? sep[1].trim() : '';
  const parts = { intro: [] };
  let current = 'intro';
  for (const line of lines) {
    const h = line.match(/^## (.+?)\s*$/);
    if (h) {
      current = Object.keys(SECTIONS).find((k) => SECTIONS[k].test(h[1])) || null;
      if (current) parts[current] ||= [];
      continue;
    }
    // quoted lines are internal notes ("> Preparata il…"): never published
    if (current && !line.startsWith('# ') && !line.startsWith('>')) parts[current].push(line);
  }
  const join = (k) => (parts[k] || []).join('\n').trim();
  return { date: meta.date || '', title, intro: join('intro'), highlights: join('highlights'), upgrade: join('upgrade'), changes: join('changes') };
}

/** Released versions of one product, newest first. `dir` may be missing (no changelog yet). */
export function loadReleases(dir) {
  if (!fs.existsSync(dir)) return [];
  const byVersion = new Map();
  for (const name of fs.readdirSync(dir)) {
    const m = name.match(RELEASE_FILE);
    if (!m) continue;
    const entry = byVersion.get(m[1]) || { version: m[1], text: {} };
    entry.text[m[2] ? 'en' : 'it'] = parseRelease(fs.readFileSync(path.join(dir, name), 'utf8'));
    byVersion.set(m[1], entry);
  }
  return [...byVersion.values()]
    .filter((r) => r.text.it?.date)
    .map((r) => ({ ...r, date: r.text.it.date }))
    .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }));
}

const anchor = (version) => `v${version}`;
const render = (md) => (md ? marked.parse(md, { async: false }) : '');

/** URL of one release inside the changelog, '' if that release is not published there. */
export const changelogLookup = (releases) => (product, version, lang) =>
  releases[product]?.some((r) => r.version === version) ? `${href('changelog', lang, `${product}/`)}#${anchor(version)}` : '';

/**
 * Writes the changelog index, one page and one RSS feed per product.
 * `releases` is {productKey: loadReleases(...)}, `products` is news/products.json,
 * `newsUrl(product, version, lang)` returns the announcement of a release or ''.
 */
export function buildChangelog({ releases, products, dist, siteUrl, template, subscribeUrl, sections = ['changelog'], newsUrl = () => '' }) {
  const keys = Object.keys(products).filter((k) => releases[k]?.length);
  if (!keys.length) {
    console.log('\nChangelog: nessun file di rilascio pubblicabile, salto /changelog/');
    return { urls: [], count: 0 };
  }
  const urls = [];
  const same = (rest) => Object.fromEntries(LANGS.map((l) => [l, href('changelog', l, rest)]));

  for (const lang of LANGS) {
    const t = UI[lang];
    const tx = TEXT[lang];
    const page = (opts) => shell({ template, siteUrl, lang, section: 'changelog', sections, ...opts });

    const chips = (key) =>
      [
        `<a class="chip" href="${href('changelog', lang)}"${!key ? ' aria-current="page"' : ''}>${t.all}</a>`,
        ...keys.map((k) => `<a class="chip" href="${href('changelog', lang, `${k}/`)}"${key === k ? ' aria-current="page"' : ''}>${esc(products[k].name)}</a>`),
      ].join('\n          ');

    const hero = (heading, lead, key, extra = '') => `      <section class="news-hero"><div class="wrap">
        <span class="eyebrow">${tx.title}</span>
        <h1>${esc(heading)}</h1>
        <p class="lead">${esc(lead)}</p>${extra}
        <div class="chips">
          ${chips(key)}
        </div>
      </div></section>`;

    const cards = keys
      .map((k) => {
        const latest = releases[k][0];
        const text = latest.text[lang] || latest.text.it;
        return `          <li class="entry">
            <div class="meta"><span class="tag">${tx.latest}</span><span class="ver">${esc(latest.version)}</span><time datetime="${latest.date}">${esc(fmtDate(latest.date, lang))}</time><span>${releases[k].length} ${tx.versions}</span></div>
            <h2><a href="${href('changelog', lang, `${k}/`)}">${esc(products[k].name)}</a></h2>
            <p>${esc(text.title || tx.untitled(latest.version))}</p>
          </li>`;
      })
      .join('\n');
    writeOut(dist, href('changelog', lang), page({
      title: `${tx.title} · AION Documentation`,
      description: tx.lead,
      alternates: same(''),
      body: `${hero(tx.title, tx.lead, null)}
      <section><div class="wrap">
        <ul class="feed">
${cards}
        </ul>
${subscribeBox(subscribeUrl, lang)}
      </div></section>`,
    }));
    urls.push(href('changelog', lang));

    for (const key of keys) {
      const prod = products[key];
      const entries = releases[key].map((r) => {
        const untranslated = !r.text[lang];
        const text = r.text[lang] || r.text.it;
        const block = (md, heading) => (md ? `<h3>${heading}</h3>\n${render(md)}` : '');
        const html = [
          render(text.intro),
          block(text.highlights, tx.highlights),
          block(text.upgrade, tx.upgrade),
          // the long list is folded away so the page stays readable
          text.changes ? `<details><summary>${tx.changes}</summary>\n${render(text.changes)}</details>` : '',
        ].join('\n');
        return { ...r, html, untranslated, title: text.title || tx.untitled(r.version), url: `${href('changelog', lang, `${key}/`)}#${anchor(r.version)}` };
      });

      const body = entries
        .map((r) => {
          const news = newsUrl(key, r.version, lang);
          return `        <article class="release" id="${anchor(r.version)}">
          <div class="meta"><span class="ver">${esc(r.version)}</span><time datetime="${r.date}">${esc(fmtDate(r.date, lang))}</time>${news ? `<a href="${esc(news)}">${tx.news} →</a>` : ''}</div>
          <h2><a href="#${anchor(r.version)}">${esc(r.title)}</a></h2>
          ${r.untranslated ? `<p class="note">${t.fallback}</p>` : ''}
          <div class="prose"${r.untranslated ? ' lang="it"' : ''}>
${r.html}
          </div>
        </article>`;
        })
        .join('\n');

      const feedHref = href('changelog', lang, `${key}/feed.xml`);
      writeOut(dist, href('changelog', lang, `${key}/`), page({
        title: `${prod.name} · ${tx.title} · AION Documentation`,
        description: `${prod.name}: ${tx.lead}`,
        alternates: same(`${key}/`),
        feed: { title: `${prod.name} · ${tx.title}`, href: feedHref },
        body: `${hero(`${prod.name} · ${tx.title}`, tx.lead, key, `\n        <a class="rss" href="${feedHref}">${rssIcon} ${t.rss}</a>`)}
      <section><div class="wrap">
        <div class="releases">
${body}
        </div>
${subscribeBox(subscribeUrl, lang)}
      </div></section>`,
      }));
      writeOut(dist, feedHref, rss({
        title: `${prod.name} · ${tx.title}`, link: href('changelog', lang, `${key}/`), description: tx.lead, lang, siteUrl,
        items: entries.map((r) => ({ title: `${prod.name} ${r.version}: ${r.title}`, url: r.url, date: r.date, category: prod.name, summary: r.title, html: r.html })),
      }));
      urls.push(href('changelog', lang, `${key}/`));
    }
  }

  writeOut(dist, '/changelog/sitemap.xml', sitemap(urls, siteUrl));
  const count = keys.reduce((n, k) => n + releases[k].length, 0);
  console.log(`\nChangelog: ${count} versioni → /changelog/ (${urls.length} pagine)`);
  return { urls, count };
}
