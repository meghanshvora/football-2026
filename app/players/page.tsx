'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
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
import { CaptainChip, Points, PositionChip } from '@/components/Bits';

type PlayerRow = {
  playerId: string;
  name: string;
  position: string;
  league: string;
  teamId: string | null;
  teamName: string | null;
  isCaptain: boolean;
  isViceCaptain: boolean;
  multiplier: number;
  appearances: number;
  rawPoints: number;
  finalPoints: number;
};

export default function PlayersPage() {
  const router = useRouter();
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [rounds, setRounds] = useState<string[]>([]);
  const [round, setRound] = useState('');
  const [position, setPosition] = useState('ALL');
  const [search, setSearch] = useState('');
  const [ownedOnly, setOwnedOnly] = useState(true);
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

  const filtered = useMemo(
    () =>
      players.filter(
        (p) =>
          (position === 'ALL' || p.position === position) &&
          (!ownedOnly || p.teamName) &&
          (!search || p.name.toLowerCase().includes(search.toLowerCase()))
      ),
    [players, position, search, ownedOnly]
  );

  return (
    <AppShell>
      <Box sx={{ mb: 3 }}>
        <Typography variant="overline" sx={{ color: 'primary.main' }}>
          {round ? `Gameweek ${round}` : 'Full season'}
        </Typography>
        <Typography variant="h4" sx={{ mt: 0.5 }}>
          Players
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', gap: 1.5, mb: 2.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField
          select
          size="small"
          label="Gameweek"
          value={round}
          onChange={(e) => setRound(e.target.value)}
          sx={{ minWidth: 150 }}
        >
          <MenuItem value="">Full season</MenuItem>
          {rounds.map((r) => (
            <MenuItem key={r} value={r}>
              Gameweek {r}
            </MenuItem>
          ))}
        </TextField>

        <ToggleButtonGroup
          size="small"
          exclusive
          value={position}
          onChange={(_e, v) => v && setPosition(v)}
        >
          {['ALL', 'GK', 'DEF', 'MID', 'FWD'].map((p) => (
            <ToggleButton key={p} value={p} sx={{ px: 1.5 }}>
              {p}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <ToggleButton
          size="small"
          value="owned"
          selected={ownedOnly}
          onChange={() => setOwnedOnly((v) => !v)}
          sx={{ px: 1.5 }}
        >
          Owned only
        </ToggleButton>

        <TextField
          size="small"
          label="Search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 180 }}
        />
      </Box>

      {loading ? (
        <Skeleton variant="rounded" height={420} />
      ) : (
        <Paper sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: 48 }}>#</TableCell>
                <TableCell>Player</TableCell>
                <TableCell>Pos</TableCell>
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
                      <Typography sx={{ fontWeight: 600 }}>{p.name}</Typography>
                      <CaptainChip isCaptain={p.isCaptain} isViceCaptain={p.isViceCaptain} />
                    </Box>
                  </TableCell>
                  <TableCell>
                    <PositionChip position={p.position} />
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {p.teamName ?? 'unowned'}
                    </Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {p.appearances}
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    <Typography variant="body2" color="text.secondary">
                      {(p.finalPoints / Math.max(p.appearances, 1)).toFixed(1)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Points value={p.finalPoints} bold />
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Typography color="text.secondary" sx={{ py: 2 }}>
                      Nothing matches those filters.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Paper>
      )}

      <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block' }}>
        Points include the captain (2x) and vice-captain (1.5x) multipliers. Tap a row for the
        gameweek-by-gameweek breakdown.
      </Typography>
    </AppShell>
  );
}
