import { Check, X } from 'lucide-react';
import { LINK_SITES } from '../import/sites';

/** What to do and what not to do with a web link, shown every time a link screen opens. */
export const LINK_DOS = [
  "Paste a novel's contents page to add many chapters, or one chapter's link.",
  'Use a site from the list below.',
  'Check the chapter opens in your browser without logging in.',
  'Keep the app open while it reads.',
];

export const LINK_DONTS = [
  "Paste locked or paid chapters: they can't be read.",
  'Paste links from other sites.',
  'Add hundreds at once: 20 at a time is kinder to the site.',
  'Share or post what you add: it is for your own reading.',
];

export function LinkGuide() {
  const group = (title: string, lines: string[], kind: 'do' | 'dont') => (
    <div className={kind}>
      <strong>{title}</strong>
      <ul>
        {lines.map((line) => (
          <li key={line}>
            {kind === 'do' ? <Check size={14} aria-hidden /> : <X size={14} aria-hidden />} <span>{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className="link-guide small" aria-label="How to use a web link">
      {group('Do', LINK_DOS, 'do')}
      {group("Don't", LINK_DONTS, 'dont')}
    </div>
  );
}

/** The sites the link import can read, as links with a short note each. */
export function LinkSites() {
  return (
    <div className="link-sites">
      <p className="small">
        <strong>Sites YoomiRead can read</strong>
      </p>
      <ul className="small">
        {LINK_SITES.map((site) => (
          <li key={site.host}>
            <a href={`https://${site.host}/`} target="_blank" rel="noopener noreferrer">
              {site.name}
            </a>{' '}
            <span className="muted">· {site.note}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
