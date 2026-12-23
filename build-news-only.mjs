// Quick preview of News and Changelog only (no product site is compiled); drafts are included.
// Changelog files are read from sibling clones: <LOCAL_REPOS_DIR or ..>/<repo>/<releases>.
// Usage: npm run news:preview  →  then  node preview.mjs
import fs from 'node:fs';
import path from 'node:path';
import { buildSections } from './sections.mjs';
import { loadReleases } from './changelog.mjs';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'products.json'), 'utf8'));
const repos = path.resolve(process.env.LOCAL_REPOS_DIR || '..');
fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'landing'), DIST, { recursive: true });
const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const releases = Object.fromEntries(
  config.products.filter((p) => p.releases).map((p) => [p.path, loadReleases(path.join(repos, p.repo, p.releases))])
);
buildSections({
  root: ROOT,
  dist: DIST,
  siteUrl: (config.siteUrl || 'https://docs.aion-asa.com').replace(/\/$/, ''),
  template,
  subscribeUrl: config.newsletterUrl || '',
  releases,
  includeDrafts: true,
});
