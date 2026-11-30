# Eileen Kolster website: notes for agents

Portfolio site for Eileen Kolster, a composer for film, documentary and games.
It's built with Vite, React 19 and wouter, and served as a static site on
Vercel. Read this before changing anything, and run the checklist at the end
before you open a PR.

## Git flow

- Vercel deploys production from `main`, so nothing lands on `main` until it
  is finished and approved.
- Small fixes: branch from `main` and open a PR into `main`.
- Larger work (a redesign, or several PRs that only make sense together):
  first create a base branch from `main` (e.g. `feat/<name>`), open every PR
  against that base, and ship it to `main` in one final PR once it is
  approved. `feat/reimagined` was the base for the 2026 redesign.
- Every PR gets a Vercel preview. Previews are behind Vercel login, so an
  agent can't open them; ask a person to check the preview.

## Pages, SEO and machine readability

Everything a crawler or AI agent reads comes from the data files and is
written at build time by `scripts/prerender-meta.mjs`. Never hand-edit
generated output.

- **Source of truth:** page titles and descriptions live in
  `src/data/seo.json`. Projects live in `src/data/projects.tsx`, which takes
  each project's title and summary from `seo.json`.
- **What the build writes:** for every route in `seo.json` it writes
  `dist/<path>.html`. Each file has its meta tags, Open Graph tags and JSON-LD,
  plus the page's content rendered to static HTML by `src/entry-prerender.tsx`
  (bundled with `vite.prerender.config.ts`). The build also writes
  `404.html`, `sitemap.xml` and `llms.txt`.
- **New page or project:** add it to `seo.json`. A new top-level page also
  goes in `pageFor()` in `src/entry-prerender.tsx` and in
  `src/pages/AnimatedRoutes.tsx`. Then run `npm run build` and check that
  `dist/sitemap.xml`, `dist/llms.txt` and the page's JSON-LD include it.
- **Don't add a catch-all SPA rewrite to `vercel.json`.** With `cleanUrls` on,
  Vercel ignores a rewrite to `/index.html` and returns 404. Every route must
  have its own prerendered file. Unknown URLs get `404.html`, with a real 404
  status. Old URLs are server redirects in `vercel.json`.
- **SSR-safe code:** components run in Node during the prerender, so never
  touch `window` or `document` while rendering. Do it in effects, or guard it
  with `typeof window === 'undefined'`.
- **JSON-LD rules:** structured data is in `structuredData()` in the prerender
  script. Eileen is a `Person` with `jobTitle` Composer. Only a project whose
  `context` is `Commission` gets a `Movie`/`VideoGame` with `musicBy` Eileen.
  An independent rescore is her own take on someone else's film, so never mark
  it as the film's score. Check the JSON-LD whenever project data, social links
  or the bio changes.
- **No-JS content:** the prerendered markup sits in
  `#root > .prerendered`. It's hidden once JavaScript runs, and the app
  replaces it on start. To check it, open a page with JavaScript off.

## Draft projects

- A project with `published: false` in `projects.tsx`, and `draft: true` in
  `seo.json`, is a draft. It's left out of the menu, the work overview, the
  sitemap and `llms.txt`. Its page is `noindex` but still opens by direct URL
  (`/work/<slug>`), so Eileen can review it.
- **Before main:** publish each draft (fill in every TODO, drop `draft`, set
  `published: true`, and confirm the footage rights for the documentary
  rescore), or remove it.

## Copy

- The site speaks in the first person, as Eileen ("I"). Testimonials stay as
  quotes in the third person.
- Each project says openly whether it's a commission, an independent rescore,
  a study project or a non-profit project.
- The brand is just "Eileen Kolster", with no studio name. Contact is plain
  email (`src/data/contact.ts`), since there's no form backend.

## Layout

- The two-column pages (/about, /work, /work/<slug>, /music) share the
  `.timeline` layout in `src/components/Timeline/Timeline.css`. The content
  column starts `3em` down (`.timeline > .column-70`), level with the fixed
  side legend. Don't add top margins to the first heading to line things up.
- Don't rely on a nested `&:first-child` in CSS: the build pipeline dropped one
  here. Use sibling selectors (`.a + .a`) instead.
- **Breakpoints:** 768px and below is mobile (hamburger menu, no side legend).
  Between 769 and 1000px the header menu is tightened, so the logo and the menu
  fit on one row (`Navigation.css`). Nav labels and the logo must never wrap.
  Check the header at 769, 850 and 1000px after any change to the header.

## Motion and audio

- **Particles** (`src/components/Particles`): the canvas follows the window on
  resize, at most once per frame, and keeps each particle's relative position.
  They're off when the visitor prefers reduced motion. The beat pulse reads
  `AdaptiveMusic.beatPosition` and `audioState.beatClock`.
- **Adaptive demo** (`src/data/adaptiveDemo.ts`, engine in
  `src/lib/adaptive/AdaptiveMusic.ts`): Eileen confirmed this timing, so don't
  change it without her. The music is 92 BPM in 4/4 (1 bar = 2.609 s), with
  60 s loops of 23 bars. A state change waits for the next bar line, stops the
  old loop with a 20–50 ms fade, and starts the transition from its beginning.
  Combat starts 2.549 s after the transition. Exploration starts 1 bar after
  it, with a 0.7 s fade-in on that first play only. The new state starts with
  only its base layer. Clicks are ignored during a transition. Everything is
  scheduled on the Web Audio clock.

## Media

Media must be converted for the web with these scripts, which need `ffmpeg`,
and `cwebp` for images:

- `npm run convert-images`: turns JPG/PNG in `src/assets/images` into WebP, at
  most 600 px on each side and quality 80.
- `npm run convert-audio`: turns WAV in `src/assets/music` into MP3 at 192 kbps.
  The adaptive stems were encoded the same way (see `adaptiveDemo.ts`).
- `npm run convert-video`: turns video in `src/assets/video` into H.264 at
  720p and CRF 28, named `*-web.mp4`. Only the `-web.mp4` files are committed.
- The showreel is self-hosted in `public/media/showreel.mp4`, not on Vimeo.

## Before you open or merge a PR

1. `npx tsc -b` (type check)
2. `npm run lint` and `npm run format:check`
3. `npm run build`. It must finish with
   `prerender-meta: wrote N pages, 404.html, sitemap.xml, llms.txt`.
4. Grep for leftover placeholders. The drafts are expected to match until
   they're published or removed:
   `grep -rnI "TODO\|placeholder\|lorem" src public scripts`
5. Look at `dist/sitemap.xml`, `dist/llms.txt` and one page's JSON-LD.
6. Ask a person to check the Vercel preview: the changed pages, the header at
   769 to 1000px, and a draft URL.
7. Before `main` only: decide on the drafts (see above), and remove the
   unused `src/data/tracks.ts` unless it's wanted.
