'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import AppShell from '@/components/AppShell';
import { CaptainChip, PlayerName, Points, PositionChip, TeamDot } from '@/components/Bits';
import { teamColor } from '@/app/theme';
import { formatMatchday } from '@/lib/rounds';

type TeamDetail = {
  team: { id: string; name: string; owners: string[]; purseSpent: number; totalPoints: number };
  players: Array<{
    playerId: string;
    name: string;
    position: string;
    league: string;
    club: string | null;
    isCaptain: boolean;
    isViceCaptain: boolean;
    mapped: boolean;
    outsideClub: { name: string; competition: string } | null;
    totalPoints: number;
    matchdays: Array<{ fixtureId: string; round: string | null; finalPoints: number }>;
  }>;
};

const ORDER = ['GK', 'DEF', 'MID', 'FWD'];

export default function TeamPage({ params }: { params: { teamId: string } }) {
  const [data, setData] = useState<TeamDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/teams/${params.teamId}`)
      .then((res) => res.json())
      .then((d) => setData(d.team ? d : null))
      .finally(() => setLoading(false));
  }, [params.teamId]);

  if (loading) {
    return (
      <AppShell>
        <Skeleton variant="rounded" height={140} sx={{ mb: 2 }} />
        <Skeleton variant="rounded" height={420} />
      </AppShell>
    );
  }
  if (!data) {
    return (
      <AppShell>
        <Typography>Team not found.</Typography>
      </AppShell>
    );
  }

  const groups = ORDER.map((pos) => ({
    pos,
    players: data.players.filter((p) => p.position === pos),
  })).filter((g) => g.players.length > 0);

  return (
    <AppShell>
      <Paper sx={{ p: { xs: 2, md: 3.5 }, mb: 3 }}>
        <Typography variant="overline" color="text.secondary">
          {data.team.owners.join(' & ')}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mt: 0.5 }}>
          <TeamDot teamName={data.team.name} />
          <Typography variant="h4" sx={{ color: teamColor(data.team.name) }}>
            {data.team.name}
          </Typography>
        </Box>
        <Box
          sx={{
            mt: 3,
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(3, 1fr)' },
          }}
        >
          <Box>
            <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>
              Total points
            </Typography>
            <Typography sx={{ fontSize: { xs: '1.4rem', md: '1.8rem' }, fontWeight: 800, color: teamColor(data.team.name), lineHeight: 1.1 }}>
              {data.team.totalPoints.toFixed(1)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>
              Squad
            </Typography>
            <Typography sx={{ fontSize: { xs: '1.4rem', md: '1.8rem' }, fontWeight: 800, lineHeight: 1.1 }}>
              {data.players.length}
            </Typography>
          </Box>
          <Box>
            <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>
              Purse spent
            </Typography>
            <Typography sx={{ fontSize: { xs: '1.4rem', md: '1.8rem' }, fontWeight: 800, lineHeight: 1.1 }}>
              {data.team.purseSpent}
              <Typography component="span" color="text.secondary" sx={{ fontSize: '1rem', ml: 0.5 }}>
                / 180 Cr
              </Typography>
            </Typography>
          </Box>
        </Box>
      </Paper>

      {groups.map((group) => (
        <Box key={group.pos} sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mb: 1.2 }}>
            <PositionChip position={group.pos} />
            <Typography variant="overline" color="text.secondary">
              {group.players.length} player{group.players.length === 1 ? '' : 's'}
            </Typography>
          </Box>
          <Paper sx={{ p: 1 }}>
            {group.players.map((p) => (
              <Box
                key={p.playerId}
                component={Link}
                href={`/players/${p.playerId}`}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.25,
                  px: { xs: 1, md: 1.5 },
                  py: 1.15,
                  minHeight: 48,
                  textDecoration: 'none',
                  borderRadius: 1,
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' },
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <PlayerName name={p.name} teamName={data.team.name} />
                    <CaptainChip isCaptain={p.isCaptain} isViceCaptain={p.isViceCaptain} />
                  </Box>
                  <Typography variant="caption" color="text.secondary">
                    {p.outsideClub?.name ?? p.club ?? 'club unknown'}
                    {' · '}
                    {p.outsideClub
                      ? `left the leagues — not scoring (${p.matchdays.length} scoring appearance${p.matchdays.length === 1 ? '' : 's'})`
                      : p.mapped
                        ? `${p.matchdays.length} appearance${p.matchdays.length === 1 ? '' : 's'}`
                        : 'club unconfirmed, no appearances yet'}
                  </Typography>
                </Box>

                <Box sx={{ display: 'flex', gap: 0.4, alignItems: 'flex-end', height: 26 }}>
                  {p.matchdays.slice(-6).map((m) => {
                    const h = Math.min(26, Math.max(3, Math.abs(m.finalPoints) * 1.1));
                    return (
                      <Box
                        key={m.fixtureId}
                        title={`${formatMatchday(m.round)}: ${m.finalPoints.toFixed(1)}`}
                        sx={{
                          width: 6,
                          height: h,
                          borderRadius: 0.5,
                          bgcolor: m.finalPoints < 0 ? 'error.main' : teamColor(data.team.name),
                          opacity: 0.85,
                        }}
                      />
                    );
                  })}
                </Box>

                <Box sx={{ width: 62, textAlign: 'right' }}>
                  <Points value={p.totalPoints} bold />
                </Box>
              </Box>
            ))}
          </Paper>
        </Box>
      ))}
    </AppShell>
  );
}
