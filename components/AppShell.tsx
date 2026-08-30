'use client';

import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LEAGUE_NAME, LEAGUE_SUBTITLE } from '@/lib/branding';

const NAV = [
  { href: '/', label: 'Standings', icon: '🏆' },
  { href: '/matchday', label: 'Gameweek', icon: '📅' },
  { href: '/players', label: 'Players', icon: '👥' },
  { href: '/rules', label: 'Rules', icon: '📖' },
  { href: '/manage', label: 'Manage', icon: '⚙️' },
];

function isActive(pathname: string | null, href: string) {
  return href === '/' ? pathname === '/' : Boolean(pathname?.startsWith(href));
}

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
          pt: 'env(safe-area-inset-top)',
        }}
      >
        <Toolbar sx={{ gap: 1, minHeight: { xs: 56, sm: 64 } }}>
          <Box
            component={Link}
            href="/"
            sx={{ display: 'flex', alignItems: 'center', gap: 1.2, textDecoration: 'none' }}
          >
            <Box
              sx={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                bgcolor: 'primary.main',
                boxShadow: '0 0 12px 2px rgba(49,214,127,0.65)',
                flexShrink: 0,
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

          {/* Desktop nav. On phones this is replaced by the bottom bar. */}
          <Box sx={{ display: { xs: 'none', md: 'flex' }, gap: 0.5 }}>
            {NAV.map((item) => {
              const active = isActive(pathname, item.href);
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
          </Box>
        </Toolbar>
      </AppBar>

      <Container
        maxWidth="lg"
        sx={{
          py: { xs: 2.5, md: 5 },
          px: { xs: 1.75, sm: 3 },
          // room for the fixed bottom bar on phones
          pb: { xs: 'calc(76px + env(safe-area-inset-bottom))', md: 5 },
        }}
      >
        {children}
      </Container>

      {/* Thumb-reachable bottom navigation, phones only. */}
      <Paper
        elevation={0}
        sx={{
          display: { xs: 'flex', md: 'none' },
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 1200,
          borderRadius: 0,
          borderLeft: 0,
          borderRight: 0,
          borderBottom: 0,
          bgcolor: 'rgba(7,9,12,0.94)',
          backdropFilter: 'blur(12px)',
          pb: 'env(safe-area-inset-bottom)',
        }}
      >
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Box
              key={item.href}
              component={Link}
              href={item.href}
              sx={{
                flex: 1,
                minHeight: 56,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.2,
                textDecoration: 'none',
                color: active ? 'primary.main' : 'text.secondary',
                borderTop: '2px solid',
                borderColor: active ? 'primary.main' : 'transparent',
              }}
            >
              <Box sx={{ fontSize: '1.05rem', lineHeight: 1 }}>{item.icon}</Box>
              <Typography sx={{ fontSize: '0.62rem', fontWeight: 700 }}>{item.label}</Typography>
            </Box>
          );
        })}
      </Paper>
    </Box>
  );
}
