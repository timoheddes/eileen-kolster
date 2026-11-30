// Post-build step: write one HTML file per route with the right <title>,
// description, canonical URL, Open Graph / Twitter tags and structured data,
// plus the page's content rendered to static HTML (src/entry-prerender.tsx,
// bundled by vite.prerender.config.ts). The site is a client-rendered SPA, so
// without this every URL ships the same empty page, and crawlers and AI agents
// that do not run JavaScript see nothing. Also writes 404.html, sitemap.xml
// and llms.txt from the same data, so they cannot drift from the site.
//
// Vercel serves a real file before applying the SPA rewrite, so
// dist/work/imom/index.html is what /work/imom returns. The React app still
// takes over in the browser as before.
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  existsSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const seo = JSON.parse(readFileSync(join(root, 'src/data/seo.json'), 'utf8'));

// Production React: no dev-only warnings or checks while rendering.
// eslint-disable-next-line no-undef
process.env.NODE_ENV = 'production';
const ssr = await import(
  pathToFileURL(join(root, 'node_modules/.prerender/entry-prerender.js')).href
);
const projectBySlug = Object.fromEntries(ssr.projects.map((p) => [p.slug, p]));

const escape = (s) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const pages = [
  ...Object.entries(seo.pages).map(([path, p]) => ({ path, ...p })),
  // Drafts get a page too, so their direct URL opens, but it is noindex and
  // stays out of the sitemap and llms.txt.
  ...Object.entries(seo.projects).map(([slug, p]) => ({
    path: `/work/${slug}`,
    title: `${p.title} | ${seo.siteName}`,
    description: p.summary,
    draft: Boolean(p.draft),
    project: projectBySlug[slug],
  })),
];
const indexed = pages.filter((p) => !p.draft);

const absolute = (path) => seo.siteUrl + (path === '/' ? '/' : path);

const instagram = 'https://www.instagram.com/eileenkolster/';
const soundcloud = 'https://soundcloud.com/ai-ling-kolster';

const person = {
  '@type': 'Person',
  '@id': `${seo.siteUrl}/#person`,
  name: seo.siteName,
  url: `${seo.siteUrl}/`,
  image: seo.siteUrl + seo.image,
  jobTitle: 'Composer',
  description: seo.pages['/'].description,
  homeLocation: { '@type': 'Place', name: 'Amsterdam, Netherlands' },
  knowsAbout: ['Film scoring', 'Documentary music', 'Video game music'],
  sameAs: [instagram, soundcloud],
};

/** schema.org data for a page: who Eileen is, and what a commission is. */
const structuredData = (page) => {
  const graph = [
    {
      '@type': 'WebSite',
      '@id': `${seo.siteUrl}/#website`,
      name: seo.siteName,
      url: `${seo.siteUrl}/`,
      inLanguage: 'en',
      author: { '@id': person['@id'] },
    },
    person,
    {
      '@type': page.path === '/about' ? 'ProfilePage' : 'WebPage',
      '@id': `${absolute(page.path)}#webpage`,
      url: absolute(page.path),
      name: page.title,
      description: page.description,
      isPartOf: { '@id': `${seo.siteUrl}/#website` },
      ...(page.path === '/about' || page.path === '/'
        ? { mainEntity: { '@id': person['@id'] } }
        : {}),
    },
  ];
  // Only commissions are Eileen's score for the work itself; rescores are her
  // own take on someone else's film, so they get no musicBy claim.
  const project = page.project;
  if (project?.context === 'Commission') {
    graph.push({
      '@type': project.kind === 'Game' ? 'VideoGame' : 'Movie',
      name: project.title,
      description: project.summary,
      url: absolute(page.path),
      musicBy: { '@id': person['@id'] },
    });
  }
  // `<` is escaped so the JSON can never close the script tag early.
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': graph,
  }).replace(/</g, '\\u003c');
};

// React 19 hoists <title>/<meta>/<link> written in components; the head
// already has them, so drop them from the body markup.
const bodyFor = (path) =>
  ssr
    .render(path)
    .replace(/<title>[\s\S]*?<\/title>/g, '')
    .replace(/<(meta|link)\b[^>]*\/?>/g, '');

const template = readFileSync(join(dist, 'index.html'), 'utf8');
if (!template.includes('</head>')) {
  throw new Error('dist/index.html has no </head>; cannot inject meta tags');
}

const render = (page) => {
  const url = absolute(page.path);
  const image = seo.siteUrl + seo.image;
  const tags = [
    page.draft || page.notFound
      ? `<meta name="robots" content="noindex" />`
      : `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escape(seo.siteName)}" />`,
    `<meta property="og:title" content="${escape(page.title)}" />`,
    `<meta property="og:description" content="${escape(page.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:alt" content="${escape(seo.imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escape(page.title)}" />`,
    `<meta name="twitter:description" content="${escape(page.description)}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<link rel="alternate" type="text/plain" title="Site summary for AI agents" href="/llms.txt" />`,
    `<script type="application/ld+json">${structuredData(page)}</script>`,
  ].join('\n    ');

  let html = template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escape(page.title)}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/,
      `<meta name="description" content="${escape(page.description)}" />`,
    );
  // The static content is for readers that do not run JavaScript. When
  // JavaScript runs, the app replaces it straight away, so it is kept
  // invisible meanwhile to avoid a flash of the unstyled copy.
  html = html.replace(
    '<meta charset="UTF-8" />',
    `<meta charset="UTF-8" />\n    <script>document.documentElement.classList.add('js')</script>\n    <style>.js #root > .prerendered{visibility:hidden}</style>`,
  );
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root"><div class="prerendered">${bodyFor(page.renderPath ?? page.path)}</div></div>`,
  );
  return html.replace('</head>', `    ${tags}\n  </head>`);
};

for (const page of pages) {
  const out =
    page.path === '/'
      ? join(dist, 'index.html')
      : join(dist, page.path, 'index.html');
  const html = render(page);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  // Also write <path>.html: with `cleanUrls` Vercel serves /work/imom from
  // work/imom.html, so both /work/imom and /work/imom/ resolve to this file.
  if (page.path !== '/') writeFileSync(join(dist, `${page.path}.html`), html);
}

// Vercel serves 404.html, with a 404 status, for any URL without a file.
writeFileSync(
  join(dist, '404.html'),
  render({
    path: '/404',
    renderPath: '/404',
    notFound: true,
    title: `Page not found | ${seo.siteName}`,
    description: 'This page does not exist.',
  }),
);

writeFileSync(
  join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexed
  .map(
    (p) => `  <url>
    <loc>${absolute(p.path)}</loc>
    <priority>${p.path === '/' ? '1.0' : p.project ? '0.7' : '0.8'}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`,
);

// llms.txt (https://llmstxt.org): a plain summary of the site for AI agents.
const line = (p) =>
  `- [${p.project?.title ?? p.title}](${absolute(p.path)}): ${p.description}`;
writeFileSync(
  join(dist, 'llms.txt'),
  `# ${seo.siteName}

> ${seo.pages['/'].description}

Eileen writes music for film, documentary and indie games. Each project page
explains the brief, the sound choices and the scored scenes, and says openly
whether it was a commission or an independent rescore.

Contact: ${ssr.CONTACT_EMAIL}

## Pages

${indexed
  .filter((p) => !p.project)
  .map(line)
  .join('\n')}

## Projects

${indexed
  .filter((p) => p.project)
  .map(
    (p) =>
      `${line(p)} (${p.project.kind}, ${p.project.context.toLowerCase()}; ${p.project.byline})`,
  )
  .join('\n')}

## Elsewhere

- [Instagram](${instagram})
- [SoundCloud](${soundcloud})
`,
);

// Precompressed copies of the old index.html would now be stale.
for (const ext of ['gz', 'br']) {
  const f = join(dist, `index.html.${ext}`);
  if (existsSync(f)) rmSync(f);
}

// eslint-disable-next-line no-undef
console.log(
  `prerender-meta: wrote ${pages.length} pages, 404.html, sitemap.xml, llms.txt`,
);
