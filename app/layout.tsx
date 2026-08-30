import type { Metadata } from 'next';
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
  description: 'Auction league standings, gameweek points and player scores',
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
