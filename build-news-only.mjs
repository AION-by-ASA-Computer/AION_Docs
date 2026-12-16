// Anteprima rapida SOLO delle novità (senza compilare i siti dei prodotti).
// Include anche le bozze. Uso: npm run news:preview  →  poi  node preview.mjs
import fs from 'node:fs';
import path from 'node:path';
import { buildNews } from './news.mjs';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'products.json'), 'utf8'));
fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'landing'), DIST, { recursive: true });
const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
buildNews({
  root: ROOT,
  dist: DIST,
  siteUrl: (config.siteUrl || 'https://docs.aion-asa.com').replace(/\/$/, ''),
  template,
  subscribeUrl: config.newsletterUrl || '',
  includeDrafts: true,
});
