import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProject, projects, SITE_URL } from '@/app/data/portfolio';

interface ProjectPageProps {
  params: { slug: string };
}

export function generateStaticParams() {
  return projects.map((project) => ({ slug: project.slug }));
}

export function generateMetadata({ params }: ProjectPageProps): Metadata {
  const project = getProject(params.slug);
  if (!project) return { title: 'Project not found', robots: { index: false, follow: false } };

  return {
    title: project.shortTitle,
    description: project.seoDescription,
    alternates: { canonical: `/projects/${project.slug}` },
    openGraph: {
      type: 'article',
      url: `${SITE_URL}/projects/${project.slug}`,
      title: `${project.title} | Sousnigdho Das`,
      description: project.seoDescription,
    },
  };
}

export default function ProjectPage({ params }: ProjectPageProps) {
  const project = getProject(params.slug);
  if (!project) notFound();

  const primaryUrl = project.liveUrl ?? project.repositoryUrl;
  const primaryLabel = project.liveUrl ? 'Open live website' : 'View GitHub repository';

  const sourceCodeSchema = project.repositoryUrl
    ? {
        '@context': 'https://schema.org',
        '@type': 'SoftwareSourceCode',
        '@id': `${SITE_URL}/projects/${project.slug}#source-code`,
        name: project.title,
        url: `${SITE_URL}/projects/${project.slug}`,
        description: project.seoDescription,
        codeRepository: project.repositoryUrl,
        programmingLanguage: project.programmingLanguages,
        contributor: {
          '@type': 'Person',
          '@id': `${SITE_URL}/#person`,
          name: 'Sousnigdho Das',
          url: `${SITE_URL}/`,
        },
      }
    : null;

  const next = projects[(projects.findIndex((p) => p.slug === project.slug) + 1) % projects.length];

  // The desk (app/(desk)/layout.tsx) projects this project as slides; this is the full, readable case file.
  return (
    <article className="desk-story">
      {sourceCodeSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(sourceCodeSchema).replace(/</g, '\\u003c'),
          }}
        />
      )}
      <p className="desk-story-kicker">{project.category} · {project.status} · {project.year}</p>
      <h1>{project.title}</h1>
      <p className="desk-story-lead">{project.summary}</p>
      {primaryUrl && (
        <p><a className="desk-story-primary" href={primaryUrl} target="_blank" rel="noreferrer">{primaryLabel} ↗</a></p>
      )}

      <h2>What it does</h2>
      <ul>{project.details.map((detail) => <li key={detail}>{detail}</li>)}</ul>

      <h2>My role</h2>
      <p>{project.role}</p>

      {project.programmingLanguages && (
        <>
          <h2>Built with</h2>
          <p>{project.programmingLanguages.join(', ')}</p>
        </>
      )}

      <h2>Links and sources</h2>
      <ul>
        {project.liveUrl && <li><a href={project.liveUrl} target="_blank" rel="noreferrer">Live website ↗</a></li>}
        {project.repositoryUrl && <li><a href={project.repositoryUrl} target="_blank" rel="noreferrer">Source code ↗</a></li>}
        {project.sources.map((source) => (
          <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label} ↗</a></li>
        ))}
      </ul>
      <p className="desk-story-note">{project.sourceNote}</p>

      <nav className="desk-story-nav" aria-label="More projects">
        <Link href="/archive">All projects</Link>
        <Link href={`/projects/${next.slug}`} scroll={false}>Next: {next.shortTitle} →</Link>
      </nav>
    </article>
  );
}
