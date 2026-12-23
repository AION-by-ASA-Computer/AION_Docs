// Build del portale docs.aion-asa.com
// Per ogni prodotto in products.json: prende la repo, compila il sito Docusaurus
// con il baseUrl giusto e lo copia in dist/<path>/. Genera anche la pagina di
// ingresso, la sitemap e robots.txt.
//
// Variabili d'ambiente:
//   GH_TOKEN         token GitHub in sola lettura (su Vercel, per le repo private)
//   GH_OWNER         (facoltativo) sovrascrive "owner" di products.json
//   LOCAL_REPOS_DIR  (solo test in locale) cartella che contiene i cloni delle repo:
//                    se esiste <LOCAL_REPOS_DIR>/<repo> compila direttamente quella
//                    cartella (sul posto, senza copiarla) invece di scaricarla da GitHub
//   BUILD_TMP_DIR    (facoltativo) dove mettere i file temporanei (default: .tmp)
//   OUT_DIR          (facoltativo) cartella di output (default: dist)

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { buildSections } from './sections.mjs';
import { loadReleases } from './changelog.mjs';

const ROOT = process.cwd();
const TMP = path.resolve(process.env.BUILD_TMP_DIR || path.join(ROOT, '.tmp'));
const DIST = path.resolve(process.env.OUT_DIR || path.join(ROOT, 'dist'));

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'products.json'), 'utf8'));
const SITE_URL = (config.siteUrl || 'https://docs.aion-asa.com').replace(/\/$/, '');
const owner = process.env.GH_OWNER || config.owner;
const token = process.env.GH_TOKEN || '';
const localDir = process.env.LOCAL_REPOS_DIR || '';

const mask = (s) => (token ? s.split(token).join('***') : s);

function run(cmd, cwd = ROOT, env = {}) {
  console.log(`\n$ ${mask(cmd)}  (in ${cwd})`);
  try {
    execSync(cmd, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
  } catch {
    throw new Error(`Comando fallito: ${mask(cmd)}`);
  }
}

function installCommand(dir) {
  if (fs.existsSync(path.join(dir, 'pnpm-lock.yaml'))) return 'corepack enable && pnpm install --frozen-lockfile';
  if (fs.existsSync(path.join(dir, 'yarn.lock'))) return 'corepack enable && yarn install --frozen-lockfile';
  if (fs.existsSync(path.join(dir, 'package-lock.json'))) return 'npm ci';
  return 'npm install --no-audit --no-fund';
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Ottiene il sorgente della repo e restituisce la cartella da compilare:
// - test in locale: la repo locale stessa, compilata sul posto (nessuna copia;
//   la build finisce in <siteDir>/build, che è già ignorata da git)
// - altrimenti: clone da GitHub dentro TMP
// Cerca il clone locale della repo in LOCAL_REPOS_DIR: prima la cartella con lo stesso
// nome, poi qualunque cartella il cui remote "origin" punti a <owner>/<repo>
// (così funziona anche se la cartella locale ha un nome diverso, es. dopo un rename)
function findLocalRepo(repo) {
  if (!localDir) return null;
  const base = path.resolve(localDir);
  const isGit = (d) => fs.existsSync(path.join(d, '.git'));
  const same = path.join(base, repo);
  if (isGit(same)) return same;
  const wanted = new RegExp(`[/:]${owner}/${repo}(\\.git)?/?$`, 'i');
  for (const name of fs.readdirSync(base)) {
    const dir = path.join(base, name);
    if (!isGit(dir)) continue;
    try {
      const url = execSync('git remote get-url origin', { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
      if (wanted.test(url)) return dir;
    } catch {
      // cartella senza remote "origin": la ignoro
    }
  }
  return null;
}

function fetchRepo(p) {
  const local = findLocalRepo(p.repo);
  if (local) {
    console.log(`\nUso la repo locale (build sul posto): ${local}`);
    return { dir: local, isLocal: true };
  }
  const repoDir = path.join(TMP, p.repo);
  const auth = token ? `x-access-token:${token}@` : '';
  const url = `https://${auth}github.com/${owner}/${p.repo}.git`;
  run(`git clone --depth 1 --branch ${p.branch || 'main'} ${url} "${repoDir}"`);
  return { dir: repoDir, isLocal: false };
}

// --- pulizia ---
fs.rmSync(TMP, { recursive: true, force: true });
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(DIST, { recursive: true });

const built = [];
// release files of each product, read while its repository is at hand (TMP is deleted at the end)
const releases = {};

for (const p of config.products) {
  console.log(`\n========== ${p.name} → /${p.path}/ ==========`);
  const { dir: repoDir, isLocal } = fetchRepo(p);
  if (p.releases) releases[p.path] = loadReleases(path.join(repoDir, p.releases));

  const siteDir = path.join(repoDir, p.siteDir || 'website');
  if (!fs.existsSync(path.join(siteDir, 'package.json'))) {
    throw new Error(`${p.repo}: non trovo package.json in "${p.siteDir}". Controlla "siteDir" in products.json.`);
  }

  // baseUrl e url passati come variabili d'ambiente (il docusaurus.config deve leggerle)
  const env = {
    DOCUSAURUS_BASE_URL: `/${p.path}/`,
    DOCUSAURUS_URL: SITE_URL,
    ...(p.env || {}),
  };

  // In locale non reinstallo se le dipendenze ci sono già (npm ci cancellerebbe node_modules)
  if (isLocal && fs.existsSync(path.join(siteDir, 'node_modules'))) {
    console.log('\nnode_modules già presente: salto l\'installazione');
  } else {
    run(installCommand(siteDir), siteDir);
  }
  run('npm run build', siteDir, env);

  const out = path.join(siteDir, 'build');
  const index = path.join(out, 'index.html');
  if (!fs.existsSync(index)) throw new Error(`${p.repo}: build completata ma manca build/index.html`);

  // Controllo che il sito sia stato compilato con il baseUrl giusto
  const html = fs.readFileSync(index, 'utf8');
  if (!html.includes(`/${p.path}/`)) {
    throw new Error(
      `${p.repo}: il sito non usa il baseUrl '/${p.path}/'. ` +
        `Nel docusaurus.config usa process.env.DOCUSAURUS_BASE_URL oppure imposta baseUrl: '/${p.path}/'.`
    );
  }

  fs.cpSync(out, path.join(DIST, p.path), { recursive: true });
  built.push({ ...p, hasSitemap: fs.existsSync(path.join(out, 'sitemap.xml')) });
}

// --- pagina di ingresso ---
fs.cpSync(path.join(ROOT, 'landing'), DIST, { recursive: true });
const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');

// --- novità (news/*.md → /news/) e changelog (file di rilascio delle repo → /changelog/) ---
// Delle notizie vanno online solo quelle con "status: published"; dei rilasci solo quelli con "date:".
const { news, changelog } = buildSections({
  root: ROOT,
  dist: DIST,
  siteUrl: SITE_URL,
  template,
  subscribeUrl: config.newsletterUrl || '',
  releases,
  includeDrafts: process.env.NEWS_INCLUDE_DRAFTS === '1',
});

// Link rapidi di un prodotto ("links" in products.json, facoltativo): tengo solo quelli
// che puntano a una pagina esistente nella build, così un link rotto non finisce online
function quickLinks(p) {
  return (p.links || []).filter((l) => {
    const rel = String(l.href || '').replace(/^\/+|\/+$/g, '');
    const base = path.join(DIST, p.path, rel);
    const ok = [path.join(base, 'index.html'), `${base}.html`].some((f) => fs.existsSync(f));
    if (!ok) console.warn(`ATTENZIONE: ${p.repo}: il link rapido "${l.label}" (${l.href}) non esiste, lo salto`);
    return ok;
  });
}

// Una card per prodotto. L'icona è l'iniziale del nome senza il prefisso "AION"
// (es. "AION Agents" → "A"); "icon" in products.json la sostituisce.
const arrow =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 5l7 7-7 7"/></svg>';
const chevron =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
const cards = built
  .map((p, i) => {
    const icon = p.icon || p.name.replace(/^AION\s+/i, '').charAt(0).toUpperCase();
    const links = quickLinks(p)
      .map((l) => {
        const href = `/${p.path}/${String(l.href).replace(/^\/+/, '')}`;
        return `                <li><a href="${escapeHtml(href)}">${escapeHtml(l.label)} ${chevron}</a></li>`;
      })
      .join('\n');
    return `          <article class="card reveal" style="--d:${(i * 0.08).toFixed(2)}s">
            <div class="card-body">
              <div class="card-main">
                <div class="card-top">
                  <span class="card-icon">${escapeHtml(icon)}</span>
                  <div><h3><a href="/${p.path}/">${escapeHtml(p.name)}</a></h3><span class="card-path">docs.aion-asa.com/${escapeHtml(p.path)}</span></div>
                </div>
                <p>${escapeHtml(p.description || '')}</p>
              </div>${links ? `\n              <ul class="quick">\n${links}\n              </ul>` : ''}
            </div>
            <a class="card-go" href="/${p.path}/">Open the ${escapeHtml(p.name)} docs ${arrow}</a>
          </article>`;
  })
  .join('\n');

// Prodotti tra cui scegliere nella ricerca (il selettore si nasconde se c'è un solo prodotto)
const options = built
  .map((p) => `              <option value="${escapeHtml(p.path)}">${escapeHtml(p.name)}</option>`)
  .join('\n');

// Riempie i segnaposto {{...}} del modello landing/index.html
const fill = (vars) => template.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
const common = {
  CARDS: cards,
  PRODUCT_OPTIONS: options,
  SELECT_CLASS: built.length > 1 ? '' : 'single',
  FIRST_PATH: built[0]?.path || '',
  PRODUCT_COUNT: `${built.length} ${built.length === 1 ? 'product' : 'products'}`,
  YEAR: String(new Date().getFullYear()),
  NEWS_LINK: `${news.count ? '<a href="/news/">News</a>' : ''}${changelog.count ? '<a href="/changelog/">Changelog</a>' : ''}`,
  NEWS_FEED: news.count ? '<link rel="alternate" type="application/rss+xml" title="AION News" href="/news/feed.xml">' : '',
};

fs.writeFileSync(
  path.join(DIST, 'index.html'),
  fill({
    ...common,
    PAGE_CLASS: 'is-home',
    TITLE: 'AION Documentation',
    ROBOTS: '',
    HERO_TITLE: 'AION <span class="serif-word">Documentation</span>',
    HERO_TEXT:
      'Guides for users, administrators and developers: installation, configuration, APIs and integrations for every AION product.',
  })
);

// --- pagina 404 ---
// Vercel mostra solo /404.html (alla radice) per qualunque percorso inesistente,
// anche dentro /<prodotto>/: stessa grafica della landing, con i link ai prodotti
fs.writeFileSync(
  path.join(DIST, '404.html'),
  fill({
    ...common,
    PAGE_CLASS: 'is-404',
    TITLE: 'Page not found · AION Documentation',
    ROBOTS: '<meta name="robots" content="noindex">',
    HERO_TITLE: 'Page <span class="serif-word">not found</span>',
    HERO_TEXT: "The page you are looking for doesn't exist or has been moved. Search the documentation or start again from a product.",
  })
);

// --- sitemap indice + robots ---
const sitemaps = [
  ...built.filter((p) => p.hasSitemap).map((p) => `  <sitemap><loc>${SITE_URL}/${p.path}/sitemap.xml</loc></sitemap>`),
  ...(news.count ? [`  <sitemap><loc>${SITE_URL}/news/sitemap.xml</loc></sitemap>`] : []),
  ...(changelog.count ? [`  <sitemap><loc>${SITE_URL}/changelog/sitemap.xml</loc></sitemap>`] : []),
].join('\n');
fs.writeFileSync(
  path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemaps}\n</sitemapindex>\n`
);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\nFatto: ${built.map((p) => '/' + p.path + '/').join(', ')}  →  ${DIST}`);
