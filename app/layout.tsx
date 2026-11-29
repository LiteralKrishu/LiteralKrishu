import type { Metadata } from 'next';
import './globals.css';
import './expedition.css';
import './festival-motion.css';
import '@/components/ui/project-art.css';
import HUDLayout from '@/components/layout/HUDLayout';
import { displayFont, handFont, monoFont } from '@/components/desk/fonts';
import {
  LINKEDIN_URL,
  PROFILE_DESCRIPTION,
  SITE_URL,
} from '@/app/data/portfolio';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Sousnigdho Das | Software Engineering Management & AI/ML',
    template: '%s | Sousnigdho Das',
  },
  description: PROFILE_DESCRIPTION,
  authors: [{ name: 'Sousnigdho Das', url: LINKEDIN_URL }],
  creator: 'Sousnigdho Das',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'profile',
    locale: 'en_IN',
    url: SITE_URL,
    title: 'Sousnigdho Das | Software Engineering Management & AI/ML',
    description: PROFILE_DESCRIPTION,
    siteName: 'Sousnigdho Das',
  },
  twitter: {
    card: 'summary',
    title: 'Sousnigdho Das | Software Engineering Management & AI/ML',
    description: PROFILE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
  },
};

const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  url: `${SITE_URL}/`,
  name: 'Sousnigdho Das',
  alternateName: 'Sousnigdho Das Portfolio',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body className={`antialiased ${displayFont.variable} ${monoFont.variable} ${handFont.variable}`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(websiteSchema).replace(/</g, '\\u003c'),
          }}
        />
        <HUDLayout>{children}</HUDLayout>
      </body>
    </html>
  );
}
