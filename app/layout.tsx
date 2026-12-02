import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'LetsJob 1.0 — Career & Funding Opportunity Workspace',
  description:
    'Evidence-led workspace for jobs, scholarships, fellowships, grants and startup funding, with profile-aware analysis, a shared action schedule and practical decision comparisons.',
  openGraph: {
    title: 'LetsJob 1.0 — Career & Funding Workspace',
    description:
      'One workspace for career opportunities and funding applications, with transparent eligibility, fit and readiness analysis.',
    type: 'website'
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
