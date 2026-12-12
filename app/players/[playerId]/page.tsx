'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import AppShell from '@/components/AppShell';
import Collapse from '@mui/material/Collapse';
import { BreakdownPills, CaptainChip, PlayerName, PositionChip } from '@/components/Bits';
import { splitMatchday } from '@/lib/rounds';

const STAT_LABELS: Record<string, string> = {
  goals: 'Goals',
  assists: 'Assists',
  shotsOnTarget: 'Shots on target',
  chancesCreated: 'Chances created',
  dribbles: 'Dribbles',
  tackles: 'Tackles',
  interceptions: 'Interceptions',
  blocks: 'Blocks',
  clearances: 'Clearances',
  recoveries: 'Recoveries',
  saves: 'Saves',
  goalsConceded: 'Goals conceded',
  foulsCommitted: 'Fouls',
  yellowCards: 'Yellow cards',
  redCards: 'Red cards',
  ownGoals: 'Own goals',
  penaltiesWon: 'Penalties won',
  penaltiesConceded: 'Penalties conceded',
  penaltiesSaved: 'Penalties saved',
  penaltiesMissed: 'Penalties missed',
  bigChancesMissed: 'Big chances missed',
  bigChancesCreated: 'Big chances created',
  clearancesOffLine: 'Clearances off the line',
  lastManTackles: 'Last-man tackles',
  woodworkHits: 'Hit the woodwork',
  errorsLeadingToGoal: 'Errors leading to goal',
};

/** Season stat grid. Zero rows are hidden so the panel stays readable. */
function StatGrid({ stats }: { stats: Record<string, number> }) {
  const entries = Object.entries(stats).filter(([, v]) => v !== 0);
  if (!entries.length) {
    return (
      <Typography variant="body2" color="text.secondary">
        No recorded actions yet.
      </Typography>
    );
  }
  return (
    <Box
      sx={{
        display: 'grid',
        gap: 1,
        gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(4, 1fr)' },
      }}
    >
      {entries.map(([k, v]) => (
        <Box
          key={k}
          sx={{
            p: 1.2,
            borderRadius: 1.5,
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'rgba(255,255,255,0.02)',
          }}
        >
          <Typography sx={{ fontSize: '1.15rem', fontWeight: 800, lineHeight: 1.1 }}>{v}</Typography>
          <Typography variant="caption" color="text.secondary">
            {STAT_LABELS[k] ?? k}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

type Detail = {
  player: {
    playerId: string;
    name: string;
    position: string;
    league: string;
    club: string | null;
    mapped: boolean;
    outsideClub: { name: string; competition: string } | null;
    teamId: string | null;
    teamName: string | null;
    isCaptain: boolean;
    isViceCaptain: boolean;
    multiplier: number;
    appearances: number;
    totalRaw: number;
    totalPoints: number;
    minutesPlayed: number;
    averageRating: number | null;
    motmCount: number;
    bestMatch: { round: string | null; points: number; match: string } | null;
    seasonStats: Record<string, number>;
  };
  matches: Array<{
    fixtureId: string;
    round: string | null;
    date: string;
    league: string;
    match: string;
    opponent: string;
    rawPoints: number;
    finalPoints: number;
    breakdown: Record<string, number>;
    minutesPlayed: number;
    rating: number | null;
    isMotm: boolean;
    stats: Record<string, number>;
  }>;
};

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <Box>
      <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>
        {label}
      </Typography>
      <Typography
        sx={{
          fontSize: '1.5rem',
          fontWeight: 800,
          lineHeight: 1.1,
          color: accent ? 'primary.main' : 'text.primary',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

export default function PlayerPage({ params }: { params: { playerId: string } }) {
  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch(`/api/players/${params.playerId}`)
      .then((res) => res.json())
      .then((d) => setData(d.player ? d : null))
      .finally(() => setLoading(false));
  }, [params.playerId]);

  if (loading) {
    return (
      <AppShell>
        <Skeleton variant="rounded" height={180} sx={{ mb: 2 }} />
        <Skeleton variant="rounded" height={300} />
      </AppShell>
    );
  }

  if (!data) {
    return (
      <AppShell>
        <Typography>Player not found.</Typography>
      </AppShell>
    );
  }

  const { player, matches } = data;
  const best = Math.max(1, ...matches.map((m) => Math.abs(m.finalPoints)));

  return (
    <AppShell>
      <Paper sx={{ p: { xs: 2, md: 3.5 }, mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <PositionChip position={player.position} />
          <Typography variant="h4" component="span">
            <PlayerName name={player.name} teamName={player.teamName} />
          </Typography>
          <CaptainChip isCaptain={player.isCaptain} isViceCaptain={player.isViceCaptain} />
        </Box>

        <Typography color="text.secondary" sx={{ mt: 0.75 }}>
          {player.club ?? 'Unknown club'} · {player.league}
          {player.teamId && (
            <>
              {' · owned by '}
              <Box
                component={Link}
                href={`/teams/${player.teamId}`}
                sx={{ color: 'secondary.main', textDecoration: 'none' }}
              >
                {player.teamName}
              </Box>
            </>
          )}
        </Typography>

        {!player.mapped && (
          <Chip
            label="Not linked to Pitch API — cannot score until they play"
            color="error"
            size="small"
            sx={{ mt: 1.5 }}
          />
        )}

        {player.outsideClub && (
          <Chip
            label={`Now at ${player.outsideClub.name} — outside the Premier League and La Liga, so nothing he does there scores. Points earned before the move stand.`}
            color="warning"
            variant="outlined"
            size="small"
            sx={{ mt: 1.5, height: 'auto', py: 0.6, '& .MuiChip-label': { whiteSpace: 'normal' } }}
          />
        )}

        <Box
          sx={{
            mt: 3,
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' },
          }}
        >
          <Stat label="Total points" value={player.totalPoints.toFixed(1)} accent />
          <Stat label="Appearances" value={String(player.appearances)} />
          <Stat
            label="Per match"
            value={player.appearances ? (player.totalPoints / player.appearances).toFixed(1) : '—'}
          />
          <Stat label="Minutes" value={String(player.minutesPlayed)} />
          <Stat
            label="Avg rating"
            value={player.averageRating != null ? player.averageRating.toFixed(2) : '—'}
          />
          <Stat label="MOTM" value={String(player.motmCount)} />
          <Stat
            label="Best week"
            value={player.bestMatch ? `${player.bestMatch.points.toFixed(0)}` : '—'}
          />
          <Stat
            label="Multiplier"
            value={player.multiplier === 1 ? '1x' : `${player.multiplier}x`}
          />
        </Box>
      </Paper>

      <Paper sx={{ p: { xs: 2, md: 2.5 }, mb: 3 }}>
        <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
          Season stats
        </Typography>
        <StatGrid stats={player.seasonStats} />
      </Paper>

      <Typography variant="h6" sx={{ mb: 1.5 }}>
        Matchday by matchday
      </Typography>

      {matches.length === 0 ? (
        <Paper sx={{ p: 3 }}>
          <Typography color="text.secondary">
            {player.mapped
              ? 'No minutes in any ingested match yet.'
              : 'No Pitch API link, so nothing can be scored yet.'}
          </Typography>
        </Paper>
      ) : (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          {matches.map((m) => {
            const negative = m.finalPoints < 0;
            return (
              <Paper key={m.fixtureId} sx={{ p: { xs: 2, md: 2.5 } }}>
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
                  <Box
                    sx={{
                      minWidth: 54,
                      textAlign: 'center',
                      py: 0.75,
                      borderRadius: 1.5,
                      bgcolor: 'rgba(255,255,255,0.05)',
                      border: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', whiteSpace: 'nowrap' }}>
                      {splitMatchday(m.round).kind}
                    </Typography>
                    <Typography sx={{ fontWeight: 800, lineHeight: 1 }}>{splitMatchday(m.round).number}</Typography>
                  </Box>

                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography sx={{ fontWeight: 600 }}>{m.match}</Typography>
                      {m.isMotm && (
                        <Chip
                          label="MOTM"
                          size="small"
                          sx={{ height: 18, fontSize: '0.62rem', bgcolor: 'warning.main', color: '#1a1200' }}
                        />
                      )}
                    </Box>
                    <Typography variant="body2" color="text.secondary">
                      {m.date ? new Date(m.date).toLocaleDateString() : ''} · {m.minutesPlayed}&apos;
                      {m.rating != null && ` · rating ${m.rating.toFixed(2)}`}
                    </Typography>
                  </Box>

                  <Box sx={{ textAlign: 'right' }}>
                    <Typography
                      sx={{
                        fontSize: '1.5rem',
                        fontWeight: 800,
                        lineHeight: 1,
                        fontVariantNumeric: 'tabular-nums',
                        color: negative ? 'error.main' : 'primary.main',
                      }}
                    >
                      {m.finalPoints.toFixed(1)}
                    </Typography>
                    {m.finalPoints !== m.rawPoints && (
                      <Typography variant="caption" color="text.secondary">
                        raw {m.rawPoints.toFixed(1)}
                      </Typography>
                    )}
                  </Box>
                </Box>

                <Box
                  sx={{
                    my: 1.5,
                    height: 4,
                    borderRadius: 2,
                    bgcolor: 'rgba(255,255,255,0.05)',
                    overflow: 'hidden',
                  }}
                >
                  <Box
                    sx={{
                      width: `${(Math.abs(m.finalPoints) / best) * 100}%`,
                      height: '100%',
                      bgcolor: negative ? 'error.main' : 'primary.main',
                    }}
                  />
                </Box>

                <BreakdownPills breakdown={m.breakdown} />

                <Box
                  onClick={() => setOpen((o) => ({ ...o, [m.fixtureId]: !o[m.fixtureId] }))}
                  sx={{
                    mt: 1.25,
                    cursor: 'pointer',
                    color: 'text.secondary',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    userSelect: 'none',
                  }}
                >
                  {open[m.fixtureId] ? '▾ Hide match stats' : '▸ Show match stats'}
                </Box>
                <Collapse in={Boolean(open[m.fixtureId])}>
                  <Box sx={{ mt: 1.25 }}>
                    <StatGrid stats={m.stats} />
                  </Box>
                </Collapse>
              </Paper>
            );
          })}
        </Box>
      )}
    </AppShell>
  );
}
