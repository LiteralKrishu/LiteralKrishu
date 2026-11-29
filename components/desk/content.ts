import {
  achievements, credentials, EMAIL_URL, GITHUB_URL, LINKEDIN_URL, PROFILE_DESCRIPTION, projects, toolkit, UNSTOP_URL,
} from '@/app/data/portfolio';

// Every section of the site is a station on the desk, in scroll order. `route` is the page that opens the
// desk at that station; `vh` is its scroll length; iso/f feed the viewfinder readout.
export const STATIONS = [
  { id: 'top', label: 'Home', route: '/', vh: 140, iso: 'ISO 100', f: 'f/8' },
  { id: 'work', label: 'Work', route: '/archive', vh: 220, iso: 'ISO 100', f: 'f/5.6' },
  { id: 'wins', label: 'Wins', route: '/achievements', vh: 200, iso: 'ISO 200', f: 'f/4' },
  { id: 'credentials', label: 'Credentials', route: '/credentials', vh: 200, iso: 'ISO 200', f: 'f/5.6' },
  { id: 'skills', label: 'Skills', route: '/arsenal', vh: 200, iso: 'ISO 400', f: 'f/4' },
  { id: 'terminal', label: 'Terminal', route: '/terminal', vh: 200, iso: 'ISO 800', f: 'f/2.8' },
  { id: 'lab', label: 'Lab', route: null, vh: 220, iso: 'ISO 800', f: 'f/2.8' },
  { id: 'about', label: 'About', route: '/identity', vh: 160, iso: 'ISO 200', f: 'f/4' },
] as const;
export type StationId = (typeof STATIONS)[number]['id'];
export const ST = Object.fromEntries(STATIONS.map((s, i) => [s.id, i])) as Record<StationId, number>;
/** Station a section page opens on, or -1. */
export const stationForRoute = (path: string) => path === '/contributions'
  ? ST.work
  : STATIONS.findIndex((s) => s.route === path && path !== '/');

// One line per project, condensed from the summaries in app/data/portfolio.ts (no new claims).
const oneLiners: Record<string, string> = {
  safecity: 'Phone sensors that flag possible distress and escalate alerts in stages.',
  transparai: 'Public procurement data in a dashboard that flags unusual patterns.',
  'agent-extension': 'A VS Code agent whose changes you review hunk by hunk.',
  scopecheck: 'Compares client requests with agreements and keeps the approvals.',
  'namma-space': 'Phone-captured interiors you can walk through and route around in 3D.',
  saathi: 'Role-scoped case intake and coordination on React and Django.',
  'nykaa-copilot': 'Match makeup colors from a photo and preview them on a selfie.',
  wobble: 'Shuffles pytest order to find and narrow order-dependent failures.',
};

const photos: Record<string, string> = {
  safecity: '/images/desk/safecity-preview.webp',
  transparai: '/images/desk/transparai-vendor-analysis.webp',
  'namma-space': '/images/desk/nammaspace-route.webp',
};

export interface WorkItem {
  slug: string;
  title: string;
  fullTitle: string;
  category: string;
  status: string;
  year: string;
  line: string;
  summary: string;
  role: string;
  details: string[];
  languages: string[];
  sources: { label: string; url: string }[];
  sourceNote: string;
  liveUrl?: string;
  repositoryUrl?: string;
  photo?: string;
  href: string;
}

export const work: WorkItem[] = projects.map((p) => ({
  slug: p.slug,
  title: p.shortTitle,
  fullTitle: p.title,
  category: p.category,
  status: p.status,
  year: p.year,
  line: oneLiners[p.slug] ?? p.summary,
  summary: p.summary,
  role: p.role,
  details: p.details,
  languages: p.programmingLanguages ?? [],
  sources: p.sources,
  sourceNote: p.sourceNote,
  liveUrl: p.liveUrl,
  repositoryUrl: p.repositoryUrl,
  photo: photos[p.slug],
  href: `/projects/${p.slug}`,
}));

export const workBySlug = (slug: string | null) => work.find((w) => w.slug === slug);
export const nextWork = (slug: string) => work[(work.findIndex((w) => w.slug === slug) + 1) % work.length];

export type Slide =
  | { kind: 'cover'; kicker: string; image?: string }
  | { kind: 'image'; kicker: string; heading: string; image: string; alt: string }
  | { kind: 'text'; kicker: string; heading: string; body: string }
  | { kind: 'list'; kicker: string; heading: string; items: string[]; note?: string }
  | { kind: 'next'; kicker: string; heading: string };

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

/** The projected strip for a project, built only from its own fields so nothing is invented or dropped. */
export function projectSlides(item: WorkItem): Slide[] {
  const n = item.details.length;
  const built = [
    ...item.languages,
    ...(item.liveUrl ? [`Live · ${host(item.liveUrl)}`] : []),
    ...(item.repositoryUrl ? [`Code · ${host(item.repositoryUrl)}`] : []),
  ];
  return [
    { kind: 'cover', kicker: `${item.category} · ${item.year}`, image: item.slug === 'scopecheck' ? '/images/desk/scopecheck/overview.webp' : item.photo },
    ...(item.slug === 'scopecheck' ? [{
      kind: 'image' as const, kicker: 'ScopeCheck', heading: 'Checking a request',
      image: '/images/desk/scopecheck/agreement.webp',
      alt: 'The signed agreement excludes online payments. ScopeCheck marks the client’s request for payments as out of scope.',
    }] : []),
    { kind: 'text', kicker: item.status, heading: 'What it is', body: item.summary },
    ...item.details.map((d, i): Slide => ({ kind: 'text', kicker: `Notes ${i + 1} / ${n}`, heading: 'In practice', body: d })),
    { kind: 'text', kicker: 'Role', heading: 'My part', body: item.role },
    ...(built.length ? [{ kind: 'list', kicker: 'Stack and links', heading: 'Built with', items: built } as Slide] : []),
    { kind: 'list', kicker: 'Evidence', heading: 'Sources', items: item.sources.map((x) => x.label), note: item.sourceNote },
    { kind: 'next', kicker: 'Next project', heading: nextWork(item.slug).title },
  ];
}

export type LabKind = 'spring-type' | 'block-stack' | 'noise-sheet';

export interface LabExperiment {
  id: LabKind;
  title: string;
  year: string;
  tag: 'Physics' | 'Shader';
  note: string;
}

// Every entry here is a live experiment on the lab mat (components/desk/scene/Lab.tsx).
export const lab: LabExperiment[] = [
  { id: 'spring-type', title: 'Spring Type', year: '2026', tag: 'Physics', note: 'Six Rapier tiles float in zero gravity. Shove them with the cursor and springs pull each one back to its slot.' },
  { id: 'block-stack', title: 'Block Stack', year: '2026', tag: 'Physics', note: 'A 21-block tower. Click the mat to drop a steel ball on it.' },
  { id: 'noise-sheet', title: 'Noise Sheet', year: '2026', tag: 'Shader', note: 'A sheet bent by 3D simplex noise in the vertex shader. The cursor presses a ripple into it.' },
];

export const PORTRAIT = '/images/sousnigdho-das.webp';

export const about = {
  name: 'Sousnigdho Das',
  description: PROFILE_DESCRIPTION,
  email: EMAIL_URL.replace('mailto:', ''),
  emailUrl: EMAIL_URL,
  links: [
    { label: 'LinkedIn', href: LINKEDIN_URL },
    { label: 'GitHub', href: GITHUB_URL },
    { label: 'Unstop', href: UNSTOP_URL },
  ],
  wins: achievements.map((a) => ({ title: a.title, date: a.date })),
  toolkit: toolkit.map((t) => ({ name: t.name, items: t.items })),
  credentialCount: credentials.length,
};

// Paint chips at the About station.
export const PALETTE = [
  { name: 'Concrete', hex: '#877869' },
  { name: 'Umber', hex: '#5e5045' },
  { name: 'Taupe', hex: '#b4aa9c' },
  { name: 'Paper', hex: '#f2ede4' },
  { name: 'Ink', hex: '#171310' },
  { name: 'Oxblood', hex: '#6e2412' },
];

/** "Third Place — SFLC.in Hackathon 2025" → ["Third Place", "SFLC.in Hackathon 2025"]. */
export function splitWin(title: string): [string, string] {
  const [head, ...rest] = title.split(' — ');
  return [head, rest.join(' — ')];
}
