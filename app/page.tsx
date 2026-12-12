'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import AppShell from '@/components/AppShell';
import StandingsHistory, { type History } from '@/components/StandingsHistory';
import { Movement, PlayerName, PositionChip, TeamDot } from '@/components/Bits';
import { teamColor } from '@/app/theme';
import { formatMatchday, shortMatchday } from '@/lib/rounds';

type Row = {
  teamId: string;
  name: string;
  owners: string[];
  totalPoints: number;
  gameweekPoints: number;
  rank: number;
  previousRank: number | null;
  movement: number | null;
};

type TopPerformer = {
  playerId: string;
  name: string;
  position: string;
  teamName: string | null;
  finalPoints: number;
} | null;

export default function HomePage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [latestRound, setLatestRound] = useState<string | null>(null);
  const [top, setTop] = useState<TopPerformer>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/leaderboard', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        setRows(data.leaderboard ?? []);
        setLatestRound(data.latestRound ?? null);
        setTop(data.topPerformer ?? null);
      })
      .finally(() => setLoading(false));

    // Loaded separately so the table paints without waiting on the chart.
    fetch('/api/history')
      .then((res) => res.json())
      .then(setHistory)
      .catch(() => setHistory(null));
  }, []);

  const leader = rows[0]?.totalPoints ?? 0;

  return (
    <AppShell>
      <Box sx={{ mb: 4 }}>
        <Typography variant="overline" sx={{ color: 'primary.main' }}>
          {latestRound ? `Through ${formatMatchday(latestRound)}` : 'Season standings'}
        </Typography>
        <Typography variant="h4" sx={{ mt: 0.5 }}>
          Standings
        </Typography>
      </Box>

      {loading ? (
        <Skeleton variant="rounded" height={340} />
      ) : (
        <Box sx={{ display: 'grid', gap: 1.5, mb: 4 }}>
          {rows.map((row) => {
            const share = leader > 0 ? Math.max(row.totalPoints / leader, 0) : 0;
            const isLeader = row.rank === 1;
            return (
              <Paper
                key={row.teamId}
                component={Link}
                href={`/teams/${row.teamId}`}
                sx={{
                  p: { xs: 1.75, md: 2.5 },
                  display: 'block',
                  textDecoration: 'none',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'border-color .15s, transform .15s',
                  borderColor: isLeader ? `${teamColor(row.name)}55` : undefined,
                  '&:hover': { borderColor: teamColor(row.name), transform: 'translateY(-1px)' },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Typography
                    sx={{
                      width: { xs: 26, md: 34 },
                      fontSize: { xs: '1.25rem', md: '1.5rem' },
                      fontWeight: 800,
                      lineHeight: 1,
                      color: isLeader ? teamColor(row.name) : 'text.secondary',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {row.rank}
                  </Typography>

                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <TeamDot teamName={row.name} />
                      <Typography
                        sx={{
                          fontWeight: 700,
                          fontSize: { xs: '0.95rem', md: '1.05rem' },
                          color: teamColor(row.name),
                        }}
                        noWrap
                      >
                        {row.name}
                      </Typography>
                      <Movement value={row.movement} />
                    </Box>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {row.owners.join(' & ')}
                    </Typography>
                  </Box>

                  <Box sx={{ textAlign: 'right' }}>
                    <Typography
                      sx={{
                        fontSize: { xs: '1.3rem', md: '1.6rem' },
                        fontWeight: 800,
                        lineHeight: 1,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {row.totalPoints.toFixed(1)}
                    </Typography>
                    {latestRound && (
                      <Typography variant="caption" color="text.secondary">
                        {shortMatchday(latestRound)}{' '}
                        <Box component="span" sx={{ color: 'primary.main', fontWeight: 700 }}>
                          +{row.gameweekPoints.toFixed(1)}
                        </Box>
                      </Typography>
                    )}
                  </Box>
                </Box>

                <Box
                  sx={{
                    mt: 1.75,
                    height: 5,
                    borderRadius: 3,
                    bgcolor: 'rgba(255,255,255,0.06)',
                    overflow: 'hidden',
                  }}
                >
                  <Box
                    sx={{
                      width: `${share * 100}%`,
                      height: '100%',
                      borderRadius: 3,
                      background: `linear-gradient(90deg, ${teamColor(row.name)}, ${teamColor(row.name)}66)`,
                    }}
                  />
                </Box>
              </Paper>
            );
          })}
        </Box>
      )}

      {history && <StandingsHistory history={history} />}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Box>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Typography variant="overline" color="text.secondary">
              Top scorer
            </Typography>
            {top ? (
              <Box
                component={Link}
                href={`/players/${top.playerId}`}
                sx={{ display: 'block', textDecoration: 'none', mt: 1 }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                  <PositionChip position={top.position} />
                  <PlayerName name={top.name} teamName={top.teamName} />
                </Box>
                <Typography variant="body2" sx={{ mt: 0.5, color: teamColor(top.teamName) }}>
                  {top.teamName}
                </Typography>
                <Typography
                  sx={{ mt: 1, fontSize: '2rem', fontWeight: 800, color: 'primary.main', lineHeight: 1 }}
                >
                  {top.finalPoints.toFixed(1)}
                </Typography>
              </Box>
            ) : (
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                No scores yet.
              </Typography>
            )}
          </Paper>
        </Box>
        <Box>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Typography variant="overline" color="text.secondary">
              Gap to top
            </Typography>
            <Box sx={{ mt: 1.5, display: 'grid', gap: 1 }}>
              {rows.slice(1).map((row) => (
                <Box key={row.teamId} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, minWidth: 0 }}>
                    <TeamDot teamName={row.name} />
                    <Typography variant="body2" sx={{ color: teamColor(row.name) }} noWrap>
                      {row.name}
                    </Typography>
                  </Box>
                  <Typography variant="body2" sx={{ fontWeight: 700, color: 'error.main' }}>
                    −{(leader - row.totalPoints).toFixed(1)}
                  </Typography>
                </Box>
              ))}
              {rows.length <= 1 && (
                <Typography color="text.secondary" variant="body2">
                  Not enough teams yet.
                </Typography>
              )}
            </Box>
          </Paper>
        </Box>
      </Box>
    </AppShell>
  );
}
