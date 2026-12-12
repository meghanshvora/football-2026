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
import Chip from '@mui/material/Chip';
import { PlayerName, PositionChip, TeamDot } from '@/components/Bits';
import { teamColor } from '@/app/theme';
import { formatMatchday } from '@/lib/rounds';

type Team = { teamId: string; name: string; owners: string[]; points: number };
type KeyFixture = {
  fixtureId: string;
  round: string | null;
  league: string;
  match: string;
  date: string;
  totalPoints: number;
  contributions: Array<{ teamName: string; points: number; players: string[] }>;
};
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
  const [keyFixtures, setKeyFixtures] = useState<KeyFixture[]>([]);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const query = round ? `?round=${round}` : '';
    const [md, pl] = await Promise.all([
      fetch(`/api/matchday${query}`).then((r) => r.json()),
      round ? fetch(`/api/players${query}`).then((r) => r.json()) : Promise.resolve({ players: [] }),
    ]);
    setTeams(md.teams ?? []);
    setKeyFixtures(md.keyFixtures ?? []);
    setRounds(md.availableRounds ?? []);
    setPlayers((pl.players ?? []).filter((p: PlayerRow) => p.teamName).slice(0, 10));
    // Land on the newest gameweek instead of "last 7 days", which empties out
    // whenever the gap between matchdays is longer than a week.
    if (!round) {
      const latest = md.latestRound ?? md.availableRounds?.[0];
      if (latest) setRound(latest);
    }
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
            {keyFixtures.length} scoring fixtures
          </Typography>
          <Typography variant="h4" sx={{ mt: 0.5 }}>
            {round ? formatMatchday(round) : 'Recent form'}
          </Typography>
        </Box>
        <TextField
          select
          size="small"
          label="Matchday"
          value={round}
          onChange={(e) => setRound(e.target.value)}
          sx={{ minWidth: 170 }}
        >
          <MenuItem value="">Last 7 days</MenuItem>
          {rounds.map((r) => (
            <MenuItem key={r} value={r}>
              {formatMatchday(r)}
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
                p: { xs: 1.5, md: 2 },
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
                <TeamDot teamName={t.name} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700, color: teamColor(t.name) }} noWrap>
                    {t.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {t.owners.join(' & ')}
                  </Typography>
                </Box>
                <Typography
                  sx={{
                    fontSize: { xs: '1.2rem', md: '1.4rem' },
                    fontWeight: 800,
                    color: i === 0 ? teamColor(t.name) : 'text.primary',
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
                    bgcolor: teamColor(t.name),
                  }}
                />
              </Box>
            </Paper>
          ))}
          {teams.length === 0 && (
            <Paper sx={{ p: 3 }}>
              <Typography color="text.secondary">Nothing scored for this matchday yet.</Typography>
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
                  gap: 1.25,
                  px: { xs: 1, md: 1.5 },
                  py: 1.1,
                  minHeight: 46,
                  textDecoration: 'none',
                  borderRadius: 1,
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' },
                }}
              >
                <Typography sx={{ width: 22, color: 'text.secondary', fontWeight: 700 }}>
                  {i + 1}
                </Typography>
                <PositionChip position={p.position} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <PlayerName name={p.name} teamName={p.teamName} />
                </Box>
                <Typography variant="body2" noWrap sx={{ mr: 1, color: teamColor(p.teamName) }}>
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

      <Typography variant="h6" sx={{ mt: 4, mb: 0.5 }}>
        Matches that mattered
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Ranked by how many points the league&apos;s owned players took from each game.
      </Typography>
      <Box sx={{ display: 'grid', gap: 1.25 }}>
        {keyFixtures.slice(0, 12).map((f) => (
          <Paper key={f.fixtureId} sx={{ p: { xs: 1.5, md: 2 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Chip label={formatMatchday(f.round)} size="small" sx={{ height: 20, fontSize: '0.62rem' }} />
              <Typography sx={{ fontWeight: 700, flex: 1, minWidth: 0 }} noWrap>
                {f.match}
              </Typography>
              <Typography sx={{ fontWeight: 800, color: 'primary.main' }}>
                {f.totalPoints.toFixed(1)}
              </Typography>
            </Box>
            <Box sx={{ mt: 1, display: 'grid', gap: 0.4 }}>
              {f.contributions.map((c) => (
                <Box key={c.teamName} sx={{ display: 'flex', gap: 1, alignItems: 'baseline' }}>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, width: 92, flexShrink: 0, color: teamColor(c.teamName) }}
                    noWrap
                  >
                    {c.teamName}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      color: c.points < 0 ? 'error.main' : 'primary.main',
                      fontWeight: 700,
                      width: 44,
                      flexShrink: 0,
                    }}
                  >
                    {c.points > 0 ? '+' : ''}
                    {c.points.toFixed(1)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" noWrap sx={{ minWidth: 0 }}>
                    {c.players.join(', ')}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Paper>
        ))}
        {keyFixtures.length === 0 && (
          <Paper sx={{ p: 3 }}>
            <Typography color="text.secondary">No scoring fixtures for this matchday yet.</Typography>
          </Paper>
        )}
      </Box>
    </AppShell>
  );
}
