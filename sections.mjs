// Builds News and Changelog together so that each one can link to the other.
// Used by the production build (build.mjs) and by the quick local preview (build-news-only.mjs).

import { buildNews, loadNews } from './news.mjs';
import { buildChangelog, changelogLookup } from './changelog.mjs';
import { href } from './site.mjs';

export function buildSections({ root, dist, siteUrl, template, subscribeUrl, releases, includeDrafts = false }) {
  const data = loadNews(root, { includeDrafts });
  const sections = [
    ...(data.items.length ? ['news'] : []),
    ...(Object.values(releases).some((r) => r.length) ? ['changelog'] : []),
  ];
  const newsUrl = (product, version, lang) => {
    const n = data.items.find((i) => i.product === product && i.version === version && i.kind === 'release');
    return n ? href('news', lang, `${product}/${n.slug}/`) : '';
  };
  const common = { dist, siteUrl, template, subscribeUrl, sections };
  const news = buildNews({ ...common, root, data, includeDrafts, changelogUrl: changelogLookup(releases) });
  const changelog = buildChangelog({ ...common, releases, products: data.products, newsUrl });
  return { news, changelog };
}
