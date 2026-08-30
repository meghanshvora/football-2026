'use client';

import { createTheme } from '@mui/material/styles';

/**
 * Broadcast-style dark theme: near-black stadium ground, a floodlit green
 * accent, and position colours reused across every table so a player's role is
 * readable at a glance without reading the label.
 */
export const POSITION_COLORS: Record<string, string> = {
  GK: '#f0b429',
  DEF: '#4aa8ff',
  MID: '#31d67f',
  FWD: '#ff5c7a',
};

/**
 * One colour per fantasy team, assigned by a stable hash of the team name so
 * every page agrees without needing a shared lookup — and a rename simply moves
 * that team to a different colour rather than breaking anything.
 */
const TEAM_PALETTE = [
  '#31d67f', // green
  '#4aa8ff', // blue
  '#ff5c7a', // pink
  '#f0b429', // amber
  '#b078ff', // violet
  '#3fd8d0', // teal
  '#ff8f4a', // orange
  '#e05fd8', // magenta
];

export function teamColor(teamName: string | null | undefined): string {
  if (!teamName) return '#8c97a5';
  let hash = 0;
  for (let i = 0; i < teamName.length; i += 1) {
    hash = (hash * 31 + teamName.charCodeAt(i)) >>> 0;
  }
  return TEAM_PALETTE[hash % TEAM_PALETTE.length];
}

const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#31d67f', contrastText: '#04120b' },
    secondary: { main: '#4aa8ff' },
    success: { main: '#31d67f' },
    error: { main: '#ff5c7a' },
    warning: { main: '#f0b429' },
    background: { default: '#07090c', paper: '#11151b' },
    divider: 'rgba(255,255,255,0.08)',
    text: { primary: '#f2f5f7', secondary: '#8c97a5' },
  },
  typography: {
    fontFamily: 'var(--font-geist-sans), system-ui, sans-serif',
    h1: { fontWeight: 800, letterSpacing: '-0.03em' },
    h4: { fontWeight: 800, letterSpacing: '-0.02em' },
    h5: { fontWeight: 700, letterSpacing: '-0.01em' },
    h6: { fontWeight: 700 },
    button: { fontWeight: 600, textTransform: 'none' },
    overline: { fontWeight: 700, letterSpacing: '0.14em', fontSize: '0.68rem' },
  },
  shape: { borderRadius: 14 },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          border: '1px solid rgba(255,255,255,0.07)',
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: 'rgba(255,255,255,0.06)' },
        head: {
          color: '#8c97a5',
          fontWeight: 700,
          fontSize: '0.7rem',
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
        },
      },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 700 } } },
  },
});

export default theme;
