'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import AppShell from '@/components/AppShell';
import { CaptainChip, PlayerName, Points, PositionChip, TeamDot } from '@/components/Bits';
import { teamColor } from '@/app/theme';
import { formatMatchday } from '@/lib/rounds';

type PlayerRow = {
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
  rawPoints: number;
  finalPoints: number;
};

type SortKey = 'points' | 'average' | 'name';

export default function PlayersPage() {
  const router = useRouter();
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [rounds, setRounds] = useState<string[]>([]);
  const [round, setRound] = useState('');
  const [position, setPosition] = useState('ALL');
  const [team, setTeam] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortKey>('points');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/players${round ? `?round=${round}` : ''}`);
    const data = await res.json();
    setPlayers(data.players ?? []);
    setRounds(data.availableRounds ?? []);
    setLoading(false);
  }, [round]);

  useEffect(() => {
    load();
  }, [load]);

  const teams = useMemo(
    () => Array.from(new Set(players.map((p) => p.teamName).filter(Boolean))).sort() as string[],
    [players]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const rows = players.filter(
      (p) =>
        (position === 'ALL' || p.position === position) &&
        (team === 'ALL' || p.teamName === team) &&
        (!q || p.name.toLowerCase().includes(q) || (p.club ?? '').toLowerCase().includes(q))
    );
    const avg = (p: PlayerRow) => p.finalPoints / Math.max(p.appearances, 1);
    return rows.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name);
      if (sort === 'average') return avg(b) - avg(a);
      return b.finalPoints - a.finalPoints;
    });
  }, [players, position, team, search, sort]);

  const filters = (
    <Box sx={{ display: 'grid', gap: 1.25, mb: 2.5 }}>
      <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
        <TextField
          select
          size="small"
          label="Matchday"
          value={round}
          onChange={(e) => setRound(e.target.value)}
          sx={{ flex: { xs: '1 1 45%', sm: '0 0 150px' } }}
        >
          <MenuItem value="">Full season</MenuItem>
          {rounds.map((r) => (
            <MenuItem key={r} value={r}>
              {formatMatchday(r)}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Team"
          value={team}
          onChange={(e) => setTeam(e.target.value)}
          sx={{ flex: { xs: '1 1 45%', sm: '0 0 170px' } }}
        >
          <MenuItem value="ALL">All teams</MenuItem>
          {teams.map((t) => (
            <MenuItem key={t} value={t}>
              {t}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Sort by"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          sx={{ flex: { xs: '1 1 45%', sm: '0 0 150px' } }}
        >
          <MenuItem value="points">Total points</MenuItem>
          <MenuItem value="average">Points per match</MenuItem>
          <MenuItem value="name">Name</MenuItem>
        </TextField>
        <TextField
          size="small"
          label="Search name or club"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ flex: { xs: '1 1 100%', sm: '1 1 200px' } }}
        />
      </Box>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={position}
        onChange={(_e, v) => v && setPosition(v)}
        sx={{ '& .MuiToggleButton-root': { flex: 1, minHeight: 38 } }}
      >
        {['ALL', 'GK', 'DEF', 'MID', 'FWD'].map((p) => (
          <ToggleButton key={p} value={p}>
            {p}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Box>
  );

  return (
    <AppShell>
      <Box sx={{ mb: 2.5 }}>
        <Typography variant="overline" sx={{ color: 'primary.main' }}>
          {round ? formatMatchday(round) : 'Full season'} · {filtered.length} players
        </Typography>
        <Typography variant="h4" sx={{ mt: 0.5 }}>
          Players
        </Typography>
      </Box>

      {filters}

      {loading ? (
        <Skeleton variant="rounded" height={420} />
      ) : (
        <>
          {/* Phones: one card per player, no horizontal scrolling. */}
          <Box sx={{ display: { xs: 'grid', md: 'none' }, gap: 1 }}>
            {filtered.map((p, i) => (
              <Paper
                key={p.playerId}
                onClick={() => router.push(`/players/${p.playerId}`)}
                sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1.25, cursor: 'pointer' }}
              >
                <Typography
                  sx={{
                    width: 22,
                    color: 'text.secondary',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    flexShrink: 0,
                  }}
                >
                  {i + 1}
                </Typography>
                <PositionChip position={p.position} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                    <PlayerName name={p.name} teamName={p.teamName} />
                    <CaptainChip isCaptain={p.isCaptain} isViceCaptain={p.isViceCaptain} />
                  </Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    noWrap
                    sx={{ display: 'block', fontStyle: p.mapped ? 'normal' : 'italic' }}
                  >
                    {p.outsideClub ? `${p.outsideClub.name} — not scoring` : p.club ?? '—'} ·{' '}
                    {p.teamName} · {p.appearances} app
                    {p.appearances === 1 ? '' : 's'}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                  <Points value={p.finalPoints} bold />
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {(p.finalPoints / Math.max(p.appearances, 1)).toFixed(1)}/match
                  </Typography>
                </Box>
              </Paper>
            ))}
          </Box>

          {/* Desktop: full table. */}
          <Paper sx={{ display: { xs: 'none', md: 'block' } }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: 48 }}>#</TableCell>
                  <TableCell>Player</TableCell>
                  <TableCell>Pos</TableCell>
                  <TableCell>Club</TableCell>
                  <TableCell>Owner</TableCell>
                  <TableCell align="right">Apps</TableCell>
                  <TableCell align="right">Avg</TableCell>
                  <TableCell align="right">Points</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((p, i) => (
                  <TableRow
                    key={p.playerId}
                    hover
                    onClick={() => router.push(`/players/${p.playerId}`)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                      {i + 1}
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <PlayerName name={p.name} teamName={p.teamName} />
                        <CaptainChip isCaptain={p.isCaptain} isViceCaptain={p.isViceCaptain} />
                        {!p.mapped && (
                          <Chip
                            label="unlinked"
                            size="small"
                            color="error"
                            sx={{ ml: 1, height: 18, fontSize: '0.62rem' }}
                          />
                        )}
                        {p.outsideClub && (
                          <Chip
                            label="left the leagues"
                            size="small"
                            color="warning"
                            variant="outlined"
                            sx={{ ml: 1, height: 18, fontSize: '0.62rem' }}
                          />
                        )}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <PositionChip position={p.position} />
                    </TableCell>
                    <TableCell>
                      <Typography
                        variant="body2"
                        sx={{
                          color: p.mapped ? 'text.primary' : 'text.secondary',
                          fontStyle: p.mapped ? 'normal' : 'italic',
                        }}
                      >
                        {p.outsideClub?.name ?? p.club ?? '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {p.outsideClub
                          ? `${p.outsideClub.competition} — no points`
                          : p.mapped
                            ? p.league
                            : 'unconfirmed'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {p.teamName}
                      </Typography>
                    </TableCell>
                    <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {p.appearances}
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" color="text.secondary">
                        {(p.finalPoints / Math.max(p.appearances, 1)).toFixed(1)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Points value={p.finalPoints} bold />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>

          {filtered.length === 0 && (
            <Paper sx={{ p: 3 }}>
              <Typography color="text.secondary">Nothing matches those filters.</Typography>
            </Paper>
          )}
        </>
      )}

      <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block' }}>
        Names are tinted by the team that owns them. Points include captain (2x) and vice-captain
        (1.5x) multipliers. An italic club is unconfirmed — that player has not featured yet. A
        player marked “left the leagues” has transferred outside the Premier League and La Liga:
        he keeps what he scored before the move and earns nothing after it.
      </Typography>
    </AppShell>
  );
}
