'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AppShell from '@/components/AppShell';
import { PositionChip } from '@/components/Bits';

type Team = { teamId: string; name: string; owners: string[]; points: number };
type Fixture = { id: string; league: string; date: string; round: string | null; status: string };
type PlayerRow = {
  playerId: string;
  name: string;
  position: string;
  teamName: string | null;
  finalPoints: number;
};

export default function MatchdayPage() {
  const [round, setRound] = useState('');
  const [rounds, setRounds] = useState<string[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const query = round ? `?round=${round}` : '';
    const [md, pl] = await Promise.all([
      fetch(`/api/matchday${query}`).then((r) => r.json()),
      round ? fetch(`/api/players${query}`).then((r) => r.json()) : Promise.resolve({ players: [] }),
    ]);
    setTeams(md.teams ?? []);
    setFixtures(md.fixtures ?? []);
    setRounds(md.availableRounds ?? []);
    setPlayers((pl.players ?? []).filter((p: PlayerRow) => p.teamName).slice(0, 10));
    // Land on the newest gameweek instead of "last 7 days", which empties out
    // whenever the gap between matchdays is longer than a week.
    if (!round && (md.availableRounds ?? []).length) setRound(md.availableRounds[0]);
    setLoading(false);
  }, [round]);

  useEffect(() => {
    load();
  }, [load]);

  const best = Math.max(1, ...teams.map((t) => t.points));

  return (
    <AppShell>
      <Box
        sx={{
          mb: 3,
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 2,
          flexWrap: 'wrap',
        }}
      >
        <Box>
          <Typography variant="overline" sx={{ color: 'primary.main' }}>
            {fixtures.length} fixtures
          </Typography>
          <Typography variant="h4" sx={{ mt: 0.5 }}>
            {round ? `Gameweek ${round}` : 'Recent form'}
          </Typography>
        </Box>
        <TextField
          select
          size="small"
          label="Gameweek"
          value={round}
          onChange={(e) => setRound(e.target.value)}
          sx={{ minWidth: 170 }}
        >
          <MenuItem value="">Last 7 days</MenuItem>
          {rounds.map((r) => (
            <MenuItem key={r} value={r}>
              Gameweek {r}
            </MenuItem>
          ))}
        </TextField>
      </Box>

      {loading ? (
        <Skeleton variant="rounded" height={280} />
      ) : (
        <Box sx={{ display: 'grid', gap: 1.5, mb: 4 }}>
          {teams.map((t, i) => (
            <Paper
              key={t.teamId}
              component={Link}
              href={`/teams/${t.teamId}`}
              sx={{
                p: 2,
                display: 'block',
                textDecoration: 'none',
                '&:hover': { borderColor: 'primary.main' },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Typography
                  sx={{ width: 24, color: 'text.secondary', fontWeight: 800 }}
                >
                  {i + 1}
                </Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700 }} noWrap>
                    {t.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {t.owners.join(' & ')}
                  </Typography>
                </Box>
                <Typography
                  sx={{
                    fontSize: '1.4rem',
                    fontWeight: 800,
                    color: i === 0 ? 'primary.main' : 'text.primary',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {t.points.toFixed(1)}
                </Typography>
              </Box>
              <Box
                sx={{
                  mt: 1.25,
                  height: 4,
                  borderRadius: 2,
                  bgcolor: 'rgba(255,255,255,0.06)',
                  overflow: 'hidden',
                }}
              >
                <Box
                  sx={{
                    width: `${(t.points / best) * 100}%`,
                    height: '100%',
                    bgcolor: i === 0 ? 'primary.main' : 'secondary.main',
                  }}
                />
              </Box>
            </Paper>
          ))}
          {teams.length === 0 && (
            <Paper sx={{ p: 3 }}>
              <Typography color="text.secondary">Nothing scored for this gameweek yet.</Typography>
            </Paper>
          )}
        </Box>
      )}

      {players.length > 0 && (
        <>
          <Typography variant="h6" sx={{ mb: 1.5 }}>
            Top performers
          </Typography>
          <Paper sx={{ p: 1 }}>
            {players.map((p, i) => (
              <Box
                key={p.playerId}
                component={Link}
                href={`/players/${p.playerId}`}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  px: 1.5,
                  py: 1.1,
                  textDecoration: 'none',
                  borderRadius: 1,
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' },
                }}
              >
                <Typography sx={{ width: 22, color: 'text.secondary', fontWeight: 700 }}>
                  {i + 1}
                </Typography>
                <PositionChip position={p.position} />
                <Typography sx={{ flex: 1, fontWeight: 600 }} noWrap>
                  {p.name}
                </Typography>
                <Typography variant="body2" color="text.secondary" noWrap sx={{ mr: 1 }}>
                  {p.teamName}
                </Typography>
                <Typography sx={{ fontWeight: 800, color: 'primary.main' }}>
                  {p.finalPoints.toFixed(1)}
                </Typography>
              </Box>
            ))}
          </Paper>
        </>
      )}
    </AppShell>
  );
}
