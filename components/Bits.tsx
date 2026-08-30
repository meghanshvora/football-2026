'use client';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import { POSITION_COLORS, teamColor } from '@/app/theme';

/**
 * Player name tinted by the fantasy team that owns him, so a mixed list makes
 * ownership obvious at a glance. Position stays readable from the pill beside it.
 */
export function PlayerName({
  name,
  teamName,
  bold = true,
}: {
  name: string;
  teamName?: string | null;
  bold?: boolean;
}) {
  return (
    <Typography
      component="span"
      sx={{ color: teamColor(teamName), fontWeight: bold ? 700 : 600 }}
      noWrap
    >
      {name}
    </Typography>
  );
}

/** Small colour dot identifying a fantasy team. */
export function TeamDot({ teamName }: { teamName: string | null | undefined }) {
  return (
    <Box
      component="span"
      sx={{
        width: 8,
        height: 8,
        borderRadius: '50%',
        flexShrink: 0,
        bgcolor: teamColor(teamName),
        boxShadow: `0 0 8px ${teamColor(teamName)}66`,
      }}
    />
  );
}

/** Team name in its own colour. */
export function TeamName({ name, bold = true }: { name: string | null; bold?: boolean }) {
  return (
    <Typography component="span" sx={{ color: teamColor(name), fontWeight: bold ? 700 : 600 }} noWrap>
      {name ?? '—'}
    </Typography>
  );
}

/** Position pill, colour-coded consistently everywhere a player is listed. */
export function PositionChip({ position }: { position: string }) {
  const color = POSITION_COLORS[position] ?? '#8c97a5';
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-block',
        minWidth: 38,
        textAlign: 'center',
        px: 0.8,
        py: 0.25,
        borderRadius: 1,
        fontSize: '0.68rem',
        fontWeight: 800,
        letterSpacing: '0.06em',
        color,
        bgcolor: `${color}1f`,
        border: `1px solid ${color}44`,
      }}
    >
      {position}
    </Box>
  );
}

/** Rank movement arrow. `null` means there is no previous gameweek to compare. */
export function Movement({ value }: { value: number | null }) {
  if (value == null) {
    return (
      <Typography component="span" variant="body2" color="text.secondary">
        –
      </Typography>
    );
  }
  if (value === 0) {
    return (
      <Typography component="span" variant="body2" color="text.secondary">
        —
      </Typography>
    );
  }
  const up = value > 0;
  return (
    <Typography
      component="span"
      variant="body2"
      sx={{ color: up ? 'success.main' : 'error.main', fontWeight: 700 }}
    >
      {up ? '▲' : '▼'}
      {Math.abs(value)}
    </Typography>
  );
}

export function CaptainChip({
  isCaptain,
  isViceCaptain,
}: {
  isCaptain: boolean;
  isViceCaptain: boolean;
}) {
  if (!isCaptain && !isViceCaptain) return null;
  return (
    <Chip
      label={isCaptain ? 'C' : 'V'}
      size="small"
      title={isCaptain ? 'Captain — 2x points' : 'Vice-captain — 1.5x points'}
      sx={{
        ml: 0.8,
        height: 18,
        fontSize: '0.62rem',
        color: isCaptain ? '#04120b' : '#04121b',
        bgcolor: isCaptain ? 'primary.main' : 'secondary.main',
      }}
    />
  );
}

/** Points, coloured by sign so negatives read instantly. */
export function Points({ value, bold = false }: { value: number; bold?: boolean }) {
  return (
    <Typography
      component="span"
      sx={{
        fontWeight: bold ? 800 : 600,
        fontVariantNumeric: 'tabular-nums',
        color: value < 0 ? 'error.main' : value === 0 ? 'text.secondary' : 'text.primary',
      }}
    >
      {value.toFixed(1)}
    </Typography>
  );
}

const BREAKDOWN_LABELS: Record<string, string> = {
  goals: 'Goals',
  assists: 'Assists',
  hatTrickBonus: 'Hat-trick',
  hatTrickAssistBonus: 'Assist hat-trick',
  chancesCreated: 'Chances created',
  shotsOnTarget: 'Shots on target',
  dribbles: 'Dribbles',
  cleanSheet: 'Clean sheet',
  saves: 'Saves',
  everyNSavesBonus: 'Save bonus',
  clearances: 'Clearances',
  ballsRecovered: 'Recoveries',
  penaltySaved: 'Penalty saved',
  goalsConceded: 'Conceded',
  penaltyMissed: 'Penalty missed',
  yellowCards: 'Yellow card',
  redCards: 'Red card',
  ownGoals: 'Own goal',
  ownGoalHatTrick: 'Own-goal hat-trick',
  manualAdjustment: 'Manual adjustment',
  motm: 'Man of the Match',
};

/** Breakdown rendered as signed pills rather than a comma string. */
export function BreakdownPills({ breakdown }: { breakdown: Record<string, number> }) {
  const entries = Object.entries(breakdown).filter(([, v]) => v !== 0);
  if (entries.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No scoring actions
      </Typography>
    );
  }
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.7 }}>
      {entries.map(([key, value]) => (
        <Box
          key={key}
          sx={{
            display: 'inline-flex',
            alignItems: 'baseline',
            gap: 0.6,
            px: 1,
            py: 0.35,
            borderRadius: 1,
            border: '1px solid',
            borderColor: value < 0 ? 'rgba(255,92,122,0.32)' : 'rgba(255,255,255,0.1)',
            bgcolor: value < 0 ? 'rgba(255,92,122,0.09)' : 'rgba(255,255,255,0.04)',
          }}
        >
          <Typography variant="caption" color="text.secondary">
            {BREAKDOWN_LABELS[key] ?? key}
          </Typography>
          <Typography
            variant="caption"
            sx={{ fontWeight: 800, color: value < 0 ? 'error.main' : 'primary.main' }}
          >
            {value > 0 ? '+' : ''}
            {value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
