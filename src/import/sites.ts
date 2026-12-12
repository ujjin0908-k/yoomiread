/**
 * The sites the link import can read, as shown in "From a web link". The page reader's allow list
 * (`ALLOWED_SITES` in netlify/edge-functions/fetch-page.ts) is made from this, so the two never differ.
 * Each site was added when the owner asked for it by name, for private reading only.
 */
export interface LinkSite {
  name: string;
  /** The site's address without https:// or www. Its subdomains are allowed too. */
  host: string;
  /** What the link import gets from it, in a few words. */
  note: string;
}

export const LINK_SITES: LinkSite[] = [
  { name: 'Kakao Page', host: 'page.kakao.com', note: 'Usually needs a login, so chapters may not come through' },
  { name: 'Naver Series', host: 'series.naver.com', note: 'Untested on a phone' },
  { name: 'Futile Devices', host: 'futiledevices.blog', note: 'Chapters and contents pages' },
  { name: 'Chrysanthemum Garden', host: 'chrysanthemumgarden.org', note: 'Chapters and contents pages' },
  { name: 'Wuxiaworld', host: 'wuxiaworld.com', note: 'Single chapters, free ones only' },
  { name: 'WTR-LAB', host: 'wtr-lab.com', note: 'Cannot be read from a link; save an ePub and use From a file' },
  { name: 'BlumeVerse', host: 'blume-verse.com', note: 'Chapters and contents pages; locked chapters cannot be read' },
  { name: 'Velicres Realm', host: 'velicresrealm.com', note: "Chapters and a novel's chapter list (paste the novel page for many)" },
  { name: 'Rainy Lotus', host: 'rainylotus.com', note: 'Chapters and contents pages; locked chapters cannot be read' },
  { name: 'Lazy Girl Translations', host: 'lazygirltranslations.com', note: 'Chapters and contents pages' },
  { name: 'A Wandering Potato', host: 'awanderingpotato.com', note: 'Chapters; novel pages list only the first few, so use Read on for the rest' },
  { name: '52书库 (52shuku)', host: '52shuku.net', note: "Chinese; a book's page lists all its pages (第1页, 第2页…)" },
  { name: 'Dummy Novels', host: 'dummynovels.com', note: 'Cannot be read from a link (its bot check blocks the reader); paste the text, or save an ePub and use From a file' },
  { name: 'Riceball07', host: 'riceball07.blogspot.com', note: 'Chapters; its list pages show only 5 posts, so use Read on for the rest' },
  { name: 'RIDI', host: 'ridibooks.com', note: 'Usually blocked by a bot check; paste the text if it fails' },
];
