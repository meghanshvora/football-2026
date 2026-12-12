import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import ThemeRegistry from '@/components/ThemeRegistry';
import { LEAGUE_FULL_NAME } from '@/lib/branding';
import './globals.css';

const geistSans = localFont({
  src: './fonts/GeistVF.woff',
  variable: '--font-geist-sans',
  weight: '100 900',
});

export const metadata: Metadata = {
  title: LEAGUE_FULL_NAME,
  description: 'Auction league standings, matchday points and player scores',
  appleWebApp: { capable: true, title: 'Golden Gavel', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
};

/**
 * Without this the page renders at a 980px desktop width on phones and every
 * table overflows. `viewportFit: cover` lets the layout paint under the
 * notch/home indicator, which the safe-area padding in globals.css accounts for.
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#07090c',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" style={{ colorScheme: 'dark' }}>
      <body className={geistSans.variable}>
        <ThemeRegistry>{children}</ThemeRegistry>
      </body>
    </html>
  );
}
