'use client';

import { useCallback, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AppShell from '@/components/AppShell';
import { PlayerName, PositionChip, TeamDot } from '@/components/Bits';
import { teamColor } from '@/app/theme';

type SquadPlayer = {
  entryId: string;
  playerId: string;
  name: string;
  position: string;
  club: string | null;
  league: string | null;
  mapped: boolean;
  isCaptain: boolean;
  isViceCaptain: boolean;
};

type TeamAudit = {
  teamId: string;
  name: string;
  owners: string[];
  total: number;
  GK: number;
  DEF: number;
  MID: number;
  FWD: number;
  laLiga: number;
  premierLeague: number;
  clubCounts: Array<{ club: string; count: number }>;
  captain: string | null;
  viceCaptain: string | null;
  unmapped: string[];
  violations: string[];
  disqualified: boolean;
  squad: SquadPlayer[];
};

const TOKEN_KEY = 'league-admin-token';

export default function ManagePage() {
  const [token, setToken] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [teams, setTeams] = useState<TeamAudit[]>([]);
  const [locked, setLocked] = useState(false);
  const [lockedAt, setLockedAt] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [syncLog, setSyncLog] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_KEY) : null;
    if (saved) setToken(saved);
    setReady(true);
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    const res = await fetch('/api/manage/squads', { headers: { 'x-league-token': token } });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? 'Could not load');
      if (res.status === 401) {
        setToken('');
        window.localStorage.removeItem(TOKEN_KEY);
      }
      return;
    }
    setError('');
    setTeams(data.teams ?? []);
    setLocked(Boolean(data.captainsLocked));
    setLockedAt(data.captainsLockedAt ?? null);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function post(path: string, body?: unknown) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'x-league-token': token, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error + (data.incomplete ? `: ${data.incomplete.join(', ')}` : ''));
        return null;
      }
      return data;
    } finally {
      setBusy(false);
    }
  }

  async function setRoles(teamId: string, captainPlayerId: string, viceCaptainPlayerId: string) {
    const data = await post('/api/manage/captains', {
      teamId,
      captainPlayerId: captainPlayerId || null,
      viceCaptainPlayerId: viceCaptainPlayerId || null,
    });
    if (data) {
      setNotice('Captain updated');
      load();
    }
  }

  async function runSync() {
    const data = await post('/api/manage/sync');
    if (data) {
      setSyncLog(data.log ?? []);
      setNotice(
        `Synced ${data.fixturesProcessed} fixtures · ${data.statsWritten} stat lines` +
          (data.newlyMapped?.length ? ` · linked ${data.newlyMapped.join(', ')}` : '')
      );
      load();
    }
  }

  async function toggleLock(next: boolean) {
    const data = await post('/api/manage/lock', { locked: next });
    if (data) {
      setNotice(next ? 'Captains locked for the season' : 'Captains unlocked');
      load();
    }
  }

  if (!ready) return <AppShell><Box /></AppShell>;

  if (!token) {
    return (
      <AppShell>
        <Typography variant="h4" sx={{ mb: 1 }}>
          Manage
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Enter the league admin token to run a sync or set captains.
        </Typography>
        <Paper sx={{ p: 3, maxWidth: 460 }}>
          <TextField
            fullWidth
            type="password"
            label="Admin token"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && tokenInput) {
                window.localStorage.setItem(TOKEN_KEY, tokenInput);
                setToken(tokenInput);
              }
            }}
          />
          <Button
            fullWidth
            variant="contained"
            sx={{ mt: 2 }}
            disabled={!tokenInput}
            onClick={() => {
              window.localStorage.setItem(TOKEN_KEY, tokenInput);
              setToken(tokenInput);
            }}
          >
            Unlock
          </Button>
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </Paper>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          flexWrap: 'wrap',
          mb: 3,
        }}
      >
        <Typography variant="h4">Manage</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="contained" onClick={runSync} disabled={busy} sx={{ minHeight: 42 }}>
            {busy ? 'Working…' : 'Run matchday sync'}
          </Button>
          <Button
            variant="text"
            color="inherit"
            onClick={() => {
              window.localStorage.removeItem(TOKEN_KEY);
              setToken('');
            }}
          >
            Sign out
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {notice && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>
          {notice}
        </Alert>
      )}

      {syncLog.length > 0 && (
        <Paper sx={{ p: 2, mb: 3 }}>
          <Typography variant="overline" color="text.secondary">
            Sync log
          </Typography>
          <Box component="pre" sx={{ m: 0, mt: 1, fontSize: '0.78rem', whiteSpace: 'pre-wrap' }}>
            {syncLog.join('\n')}
          </Box>
        </Paper>
      )}

      <Paper sx={{ p: 2.5, mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1, minWidth: 220 }}>
            <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>
              Captain status
            </Typography>
            <Typography sx={{ fontWeight: 700 }}>
              {locked ? 'Locked for the season' : 'Open for changes'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {locked
                ? `Locked${lockedAt ? ` on ${new Date(lockedAt).toLocaleDateString()}` : ''}. Per the league rules a captain can only change if he is ruled out for the season.`
                : 'Set every captain and vice-captain, then lock them in. After locking, this page shows them read-only.'}
            </Typography>
          </Box>
          {locked ? (
            <Chip label="🔒 Locked" color="warning" />
          ) : (
            <Button variant="outlined" onClick={() => toggleLock(true)} disabled={busy}>
              Lock captains for the season
            </Button>
          )}
        </Box>
      </Paper>

      <Box sx={{ display: 'grid', gap: 2 }}>
        {teams.map((team) => {
          const captainId = team.squad.find((p) => p.isCaptain)?.playerId ?? '';
          const viceId = team.squad.find((p) => p.isViceCaptain)?.playerId ?? '';
          return (
            <Paper key={team.teamId} sx={{ p: 2.5 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, flexWrap: 'wrap' }}>
                <TeamDot teamName={team.name} />
                <Typography variant="h6" sx={{ color: teamColor(team.name) }}>
                  {team.name}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {team.owners.join(' & ')}
                </Typography>
              </Box>

              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {team.total} players · {team.GK} GK / {team.DEF} DEF / {team.MID} MID / {team.FWD} FWD
                · {team.laLiga} La Liga / {team.premierLeague} Premier League
                {team.clubCounts[0] &&
                  ` · most from one club: ${team.clubCounts[0].count} ${team.clubCounts[0].club}`}
              </Typography>

              {team.violations.length > 0 && (
                <Alert severity={team.disqualified ? 'error' : 'warning'} sx={{ mt: 1.5 }}>
                  {team.violations.map((v) => (
                    <Box key={v}>{v}</Box>
                  ))}
                </Alert>
              )}
              {team.unmapped.length > 0 && (
                <Alert severity="info" sx={{ mt: 1.5 }}>
                  Not yet linked (score 0 until they play): {team.unmapped.join(', ')}
                </Alert>
              )}

              <Divider sx={{ my: 2 }} />

              <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                Squad — check each name against the club he was bought from. Italic clubs are
                unconfirmed: that player has not featured yet, so it is only what the sheet said.
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gap: 0.5,
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  mb: 2,
                }}
              >
                {team.squad.map((p) => (
                  <Box
                    key={p.playerId}
                    sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.3 }}
                  >
                    <PositionChip position={p.position} />
                    <PlayerName name={p.name} teamName={team.name} bold={false} />
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      noWrap
                      sx={{ flex: 1, fontStyle: p.mapped ? 'normal' : 'italic' }}
                      title={p.mapped ? 'Confirmed from match data' : 'Not confirmed — no appearances yet'}
                    >
                      {p.club ?? 'club unknown'}
                    </Typography>
                    {!p.mapped && (
                      <Chip
                        label="unconfirmed"
                        size="small"
                        color="warning"
                        sx={{ height: 16, fontSize: '0.58rem' }}
                      />
                    )}
                  </Box>
                ))}
              </Box>

              <Divider sx={{ my: 2 }} />

              {locked ? (
                <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                  <Box>
                    <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>
                      Captain · 2x
                    </Typography>
                    <Typography sx={{ fontWeight: 700 }}>{team.captain ?? '—'}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>
                      Vice-captain · 1.5x
                    </Typography>
                    <Typography sx={{ fontWeight: 700 }}>{team.viceCaptain ?? '—'}</Typography>
                  </Box>
                </Box>
              ) : (
                <Box
                  sx={{
                    display: 'grid',
                    gap: 2,
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  }}
                >
                  <TextField
                    select
                    size="small"
                    label="Captain · 2x"
                    value={captainId}
                    onChange={(e) => setRoles(team.teamId, e.target.value, viceId)}
                  >
                    <MenuItem value="">— none —</MenuItem>
                    {team.squad.map((p) => (
                      <MenuItem key={p.playerId} value={p.playerId} disabled={p.playerId === viceId}>
                        {p.name} ({p.position}) — {p.club ?? 'unknown club'}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Vice-captain · 1.5x"
                    value={viceId}
                    onChange={(e) => setRoles(team.teamId, captainId, e.target.value)}
                  >
                    <MenuItem value="">— none —</MenuItem>
                    {team.squad.map((p) => (
                      <MenuItem
                        key={p.playerId}
                        value={p.playerId}
                        disabled={p.playerId === captainId}
                      >
                        {p.name} ({p.position}) — {p.club ?? 'unknown club'}
                      </MenuItem>
                    ))}
                  </TextField>
                </Box>
              )}
            </Paper>
          );
        })}
      </Box>
    </AppShell>
  );
}
