// Build-time only (see scripts/prerender-meta.mjs): renders each page's
// content to static HTML so crawlers and AI agents that do not run
// JavaScript can read the site. The browser never loads this file; the app
// replaces this markup when it starts (createRoot in main.tsx).
import { renderToString } from 'react-dom/server';
import { Router } from 'wouter';

import Home from './pages/Home';
import Biography from './pages/Biography';
import Music from './pages/Music';
import WorkSection from './pages/WorkSection';
import Contact from './pages/Contact';
import NotFound from './pages/NotFound';

const nav = [
  ['/', 'Home'],
  ['/work', 'My work'],
  ['/music', 'My music'],
  ['/about', 'My story'],
  ['/contact', 'Contact'],
];

const pageFor = (path: string) => {
  if (path === '/') return <Home />;
  if (path === '/about') return <Biography />;
  if (path === '/music') return <Music />;
  if (path === '/contact') return <Contact />;
  if (path.startsWith('/work')) return <WorkSection />;
  return <NotFound />;
};

export const render = (path: string) =>
  renderToString(
    <Router ssrPath={path}>
      <header>
        <a href="/">Eileen Kolster</a>
        <nav aria-label="Main">
          {nav.map(([href, label]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
      </header>
      <main>
        <div className="page-content">{pageFor(path)}</div>
      </main>
    </Router>,
  );

export { projects } from './data/projects';
export { CONTACT_EMAIL } from './data/contact';
