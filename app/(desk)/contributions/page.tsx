import type { Metadata } from 'next';
import { ArrowUpRight, GitPullRequest, GitPullRequestClosed } from 'lucide-react';
import { CONTRIBUTIONS_CHECKED, SECURITY_PRS_URL, securityContributions } from '@/app/data/contributions';
import './contributions.css';

export const metadata: Metadata = {
  title: 'Open source contributions',
  description: 'Pull requests by Sousnigdho Das (LiteralKrishu) to S-AI-Projects/Security-101, with runnable security exercises, tests and documentation.',
  alternates: { canonical: '/contributions' },
};

export default function Contributions() {
  const open = securityContributions.filter(pr => pr.status === 'Open').length;
  const closed = securityContributions.filter(pr => pr.status === 'Closed').length;
  return (
    <section className="contributions" aria-labelledby="contributions-title">
      <header className="contributions-header">
        <p className="contributions-kicker"><GitPullRequest size={16} aria-hidden="true" /> Open source</p>
        <h1 id="contributions-title">Contributing to<br /><span>Security-101.</span></h1>
        <p className="contributions-intro">Security lessons brought into practice through runnable Python exercises, tests, and documentation. My pull requests to S-AI-Projects/Security-101.</p>
        <a className="contributions-source" href={SECURITY_PRS_URL} target="_blank" rel="noreferrer">View on GitHub <ArrowUpRight size={16} aria-hidden="true" /></a>
      </header>
      <div className="contributions-register">
        <dl className="contributions-totals">
          <div><dt>Pull requests</dt><dd>{securityContributions.length}</dd></div>
          <div><dt>Open</dt><dd>{open}</dd></div>
          <div><dt>Closed</dt><dd>{closed}</dd></div>
        </dl>
        <p className="contributions-checked">Checked <time dateTime={CONTRIBUTIONS_CHECKED}>29 November 2026</time>. Each link opens the current GitHub record.</p>
        <ol className="contributions-list">
          {securityContributions.map(pr => {
            const Icon = pr.status === 'Closed' ? GitPullRequestClosed : GitPullRequest;
            return (
              <li key={pr.number}>
                <a className="contribution-row" href={pr.url} target="_blank" rel="noreferrer">
                  <span className="contribution-number">#{pr.number}</span>
                  <span className="contribution-title">{pr.title}</span>
                  <span className="contribution-state" data-state={pr.status.toLowerCase()}><Icon size={15} aria-hidden="true" />{pr.status}</span>
                  <ArrowUpRight className="contribution-arrow" size={18} aria-hidden="true" />
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
