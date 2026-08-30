'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import AppShell from '@/components/AppShell';
import { CaptainChip, Movement, PositionChip } from '@/components/Bits';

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
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/leaderboard')
      .then((res) => res.json())
      .then((data) => {
        setRows(data.leaderboard ?? []);
        setLatestRound(data.latestRound ?? null);
        setTop(data.topPerformer ?? null);
      })
      .finally(() => setLoading(false));
  }, []);

  const leader = rows[0]?.totalPoints ?? 0;

  return (
    <AppShell>
      <Box sx={{ mb: 4 }}>
        <Typography variant="overline" sx={{ color: 'primary.main' }}>
          {latestRound ? `Through gameweek ${latestRound}` : 'Season standings'}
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
                  p: { xs: 2, md: 2.5 },
                  display: 'block',
                  textDecoration: 'none',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'border-color .15s, transform .15s',
                  borderColor: isLeader ? 'rgba(49,214,127,0.35)' : undefined,
                  '&:hover': { borderColor: 'primary.main', transform: 'translateY(-1px)' },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Typography
                    sx={{
                      width: 34,
                      fontSize: '1.5rem',
                      fontWeight: 800,
                      lineHeight: 1,
                      color: isLeader ? 'primary.main' : 'text.secondary',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {row.rank}
                  </Typography>

                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography sx={{ fontWeight: 700, fontSize: '1.05rem' }} noWrap>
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
                        fontSize: '1.6rem',
                        fontWeight: 800,
                        lineHeight: 1,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {row.totalPoints.toFixed(1)}
                    </Typography>
                    {latestRound && (
                      <Typography variant="caption" color="text.secondary">
                        GW{latestRound}{' '}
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
                      background: isLeader
                        ? 'linear-gradient(90deg,#31d67f,#8ef0bb)'
                        : 'linear-gradient(90deg,#2f6f52,#4aa8ff)',
                    }}
                  />
                </Box>
              </Paper>
            );
          })}
        </Box>
      )}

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
                  <Typography sx={{ fontWeight: 700, fontSize: '1.1rem' }}>{top.name}</Typography>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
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
                <Box key={row.teamId} sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {row.name}
                  </Typography>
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
