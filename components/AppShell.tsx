'use client';

import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LEAGUE_NAME, LEAGUE_SUBTITLE } from '@/lib/branding';

const NAV = [
  { href: '/', label: 'Standings' },
  { href: '/matchday', label: 'Gameweek' },
  { href: '/players', label: 'Players' },
  { href: '/rules', label: 'Rules' },
  { href: '/manage', label: 'Manage' },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <Box sx={{ minHeight: '100vh' }}>
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: 'rgba(7,9,12,0.82)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Toolbar sx={{ gap: 1 }}>
          <Box
            component={Link}
            href="/"
            sx={{ display: 'flex', alignItems: 'center', gap: 1.2, textDecoration: 'none', mr: 2 }}
          >
            <Box
              sx={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                bgcolor: 'primary.main',
                boxShadow: '0 0 12px 2px rgba(49,214,127,0.65)',
              }}
            />
            <Box>
              <Typography
                variant="overline"
                sx={{ color: 'primary.main', lineHeight: 1, display: 'block' }}
              >
                {LEAGUE_NAME}
              </Typography>
              <Typography sx={{ color: 'text.primary', fontWeight: 800, lineHeight: 1.1 }}>
                {LEAGUE_SUBTITLE.replace('Auction League ', '')}
              </Typography>
            </Box>
          </Box>

          <Box sx={{ flexGrow: 1 }} />

          {NAV.map((item) => {
            const active =
              item.href === '/' ? pathname === '/' : pathname?.startsWith(item.href);
            return (
              <Button
                key={item.href}
                component={Link}
                href={item.href}
                sx={{
                  color: active ? 'primary.main' : 'text.secondary',
                  bgcolor: active ? 'rgba(49,214,127,0.1)' : 'transparent',
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.06)' },
                }}
              >
                {item.label}
              </Button>
            );
          })}
        </Toolbar>
      </AppBar>
      <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }}>
        {children}
      </Container>
    </Box>
  );
}
