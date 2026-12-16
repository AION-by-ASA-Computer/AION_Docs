#!/usr/bin/env node
// Trasforma un file di rilascio dell'Hub (RELEASE_<versione>_cpadmin.md) in una BOZZA di notizia.
//
//   node scripts/import-release.mjs --product hub --file RELEASE_0.7.2_cpadmin.md --date 2026-12-12 [--out news/hub] [--force]
//
// Prende SOLO le sezioni pensate per i clienti:
//   - "Novità" | "Changelog (breve)" | "Changelog"           → corpo della notizia
//   - "Aggiornamento" | "upgrade_notice"                      → "Come aggiornare"
// Lascia fuori: Stato, Metadati cpadmin (sha256, registry interno), Collaudo, Note di rilascio,
// Procedura, Changelog (tecnico). Sono note operative interne, non vanno sul sito pubblico.
//
// Il risultato è sempre `status: draft`: va riletto e pubblicato a mano cambiando in `published`.
// Non sovrascrive file esistenti (usa --force per farlo).

import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
    return acc;
  }, [])
);

if (!args.file || !args.product) {
  console.error('Uso: node scripts/import-release.mjs --product hub --file RELEASE_X.Y.Z_cpadmin.md --date AAAA-MM-GG [--out news/hub] [--force]');
  process.exit(2);
}

const BODY_SECTIONS = [/^novit[àa]$/i, /^changelog( \(breve\))?$/i];
const UPDATE_SECTIONS = [/^aggiornamento$/i, /^upgrade_notice$/i];

export function convert(src, { fileName = '' } = {}) {
  const lines = src.split(/\r?\n/);
  const h1 = lines.find((l) => /^# /.test(l)) || '';
  const version =
    (fileName.match(/RELEASE_(\d+\.\d+\.\d+[\w.-]*?)_cpadmin/i) || [])[1] ||
    (h1.match(/(\d+\.\d+\.\d+)/) || [])[1];
  if (!version) throw new Error('Versione non trovata (nome file o titolo)');

  // Titolo: "# AION Hub 0.7.2 · Titolo breve" → "Titolo breve". Nei file vecchi non c'è.
  const sep = h1.match(/\s[·—-]\s(.+)$/);
  let title = sep && !/cpadmin\s*\/\s*harbor/i.test(sep[1]) ? sep[1].trim() : '';

  // Dividi in sezioni "## ..."
  const sections = [];
  let cur = { name: '', text: [] };
  for (const l of lines) {
    const m = l.match(/^## (.+?)\s*$/);
    if (m) {
      sections.push(cur);
      cur = { name: m[1].trim(), text: [] };
    } else cur.text.push(l);
  }
  sections.push(cur);

  // Introduzione: tolgo il titolo e le note interne tra citazioni ("> Preparata il…, da rilasciare…")
  const intro = sections[0].text.filter((l) => !/^# /.test(l) && !/^>/.test(l)).join('\n').trim();
  const pick = (patterns) => sections.find((s) => patterns.some((p) => p.test(s.name)));
  const bodySec = pick(BODY_SECTIONS);
  const updSec = pick(UPDATE_SECTIONS);
  if (!bodySec && !intro) return null;

  const clean = (t) => t.filter((l) => !/^>\s*(Preparata|Bozza|Da rilasciare|Nota interna)/i.test(l)).join('\n').trim();

  // Sommario: primo paragrafo di testo dell'introduzione (non elenco, non tabella)
  const paras = (intro || '').split(/\n\s*\n/).filter(Boolean);
  const firstIdx = paras.findIndex((p) => !/^[-*|#>]/.test(p.trim()));
  const plain = (t) =>
    t
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[`*]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  let summary = firstIdx >= 0 ? plain(paras[firstIdx]) : '';
  // se il sommario viene dall'introduzione, nel testo non lo ripeto
  const introRest = firstIdx >= 0 ? paras.filter((_, i) => i !== firstIdx) : paras;
  if (!summary && bodySec) {
    const b = clean(bodySec.text).split('\n').find((l) => /^[-*]\s/.test(l));
    summary = plain((b || '').replace(/^[-*]\s+/, ''));
  }
  if (summary.length > 260) summary = summary.slice(0, 257).replace(/\s+\S*$/, '') + '…';

  let body = '';
  if (introRest.length) body += introRest.join('\n\n') + '\n\n';
  if (bodySec) body += `## Novità\n\n${clean(bodySec.text)}\n\n`;
  if (updSec && clean(updSec.text)) body += `## Come aggiornare\n\n${clean(updSec.text)}\n`;

  if (title) title = title.charAt(0).toUpperCase() + title.slice(1);
  if (!title) title = `Novità della versione ${version}`;

  return { version, title, summary, body: body.trim() + '\n' };
}

const file = String(args.file);
const src = fs.readFileSync(file, 'utf8');
const r = convert(src, { fileName: path.basename(file) });
if (!r) {
  console.error(`${path.basename(file)}: nessuna sezione pubblica (Novità/Changelog): salto.`);
  process.exit(3);
}

const date = String(args.date || '').trim();
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
  console.error('Serve --date AAAA-MM-GG (data di rilascio).');
  process.exit(2);
}

const q = (s) => `"${String(s).replace(/"/g, '\\"')}"`;
const out = `---
product: ${args.product}
kind: release
version: ${r.version}
title: ${q(r.title)}
date: ${date}
status: draft
summary: ${q(r.summary)}
---

${r.body}`;

const dir = String(args.out || path.join('news', args.product));
fs.mkdirSync(dir, { recursive: true });
const dest = path.join(dir, `${r.version}.md`);
if (fs.existsSync(dest) && !args.force) {
  console.error(`${dest} esiste già: non lo sovrascrivo (usa --force).`);
  process.exit(4);
}
fs.writeFileSync(dest, out);
console.log(`Bozza creata: ${dest}`);
