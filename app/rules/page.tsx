'use client';

import { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import AppShell from '@/components/AppShell';
import { PositionChip } from '@/components/Bits';
import type { ScoringRulesPayload } from '@/lib/types';

const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'] as const;
type Pos = (typeof POSITIONS)[number];

type Row = {
  action: string;
  note?: string;
  values: Record<Pos, number | null>;
  source: 'auto' | 'manual';
};

/** `null` means the action earns nothing for that position. */
function all(n: number): Record<Pos, number | null> {
  return { GK: n, DEF: n, MID: n, FWD: n };
}
function only(map: Partial<Record<Pos, number>>): Record<Pos, number | null> {
  return {
    GK: map.GK ?? null,
    DEF: map.DEF ?? null,
    MID: map.MID ?? null,
    FWD: map.FWD ?? null,
  };
}
function fromPositional(v: Record<string, number>): Record<Pos, number | null> {
  return only(
    Object.fromEntries(POSITIONS.filter((p) => v[p] !== 0).map((p) => [p, v[p]])) as Partial<
      Record<Pos, number>
    >
  );
}

function buildRows(r: ScoringRulesPayload): Array<{ group: string; rows: Row[] }> {
  return [
    {
      group: 'Attacking',
      rows: [
        { action: 'Goal scored', values: fromPositional(r.goalPoints), source: 'auto' },
        { action: 'Assist', values: fromPositional(r.assistPoints), source: 'auto' },
        {
          action: 'Hat-trick',
          note: '3 or more goals in a match',
          values: fromPositional(r.hatTrickBonus),
          source: 'auto',
        },
        {
          action: 'Assist hat-trick',
          note: '3 or more assists in a match',
          values: fromPositional(r.hatTrickAssistBonus),
          source: 'auto',
        },
        { action: 'Chance created', values: fromPositional(r.chanceCreatedPoints), source: 'auto' },
        { action: 'Shot on target', values: fromPositional(r.shotOnTargetPoints), source: 'auto' },
        { action: 'Successful dribble', values: fromPositional(r.dribblePoints), source: 'auto' },
        { action: 'Penalty won', values: fromPositional(r.penaltyWonPoints), source: 'auto' },
        {
          action: 'Big chance created',
          note: 'the pass that sets up a clear opportunity',
          values: fromPositional(r.bigChanceCreatedPoints),
          source: 'auto',
        },
        {
          action: 'Big chance missed',
          note: 'clear opportunity not taken',
          values: fromPositional(r.bigChanceMissedPenalty),
          source: 'auto',
        },
        { action: 'Hit the woodwork', values: fromPositional(r.woodworkPoints), source: 'auto' },
      ],
    },
    {
      group: 'Defensive',
      rows: [
        {
          action: 'Clean sheet',
          note: 'team concedes 0, any minutes played',
          values: fromPositional(r.cleanSheetPoints),
          source: 'auto',
        },
        { action: 'Save', values: fromPositional(r.savePoints), source: 'auto' },
        {
          action: `Every ${r.everyNSavesBonus.n} saves`,
          note: 'keepers only, on top of the per-save points',
          values: only({ GK: r.everyNSavesBonus.points }),
          source: 'auto',
        },
        { action: 'Clearance', values: fromPositional(r.clearancePoints), source: 'auto' },
        {
          action: 'Ball recovered',
          values: fromPositional(r.ballRecoveredPoints),
          source: 'auto',
        },
        {
          action: 'Goal conceded',
          note: 'per goal the team concedes',
          values: only({ GK: r.goalConcededPenalty, DEF: r.goalConcededPenalty }),
          source: 'auto',
        },
        { action: 'Penalty saved', values: only({ GK: r.penaltySavedPoints }), source: 'auto' },
        { action: 'Tackle', values: fromPositional(r.tacklePoints), source: 'auto' },
        { action: 'Interception', values: fromPositional(r.interceptionPoints), source: 'auto' },
        { action: 'Block', values: fromPositional(r.blockPoints), source: 'auto' },
        {
          action: 'Clearance off the line',
          note: 'goal-line clearance',
          values: fromPositional(r.clearanceOffLinePoints),
          source: 'auto',
        },
        {
          action: 'Last-man tackle',
          note: 'last defender stops a clear run',
          values: fromPositional(r.lastManTacklePoints),
          source: 'auto',
        },
      ],
    },
    {
      group: 'Discipline & bonus',
      rows: [
        { action: 'Foul committed', values: fromPositional(r.foulPenalty), source: 'auto' },
        { action: 'Yellow card', values: fromPositional(r.yellowCardPenalty), source: 'auto' },
        { action: 'Red card', values: fromPositional(r.redCardPenalty), source: 'auto' },
        { action: 'Own goal', values: fromPositional(r.ownGoalPenalty), source: 'auto' },
        {
          action: 'Own-goal hat-trick',
          note: '3 own goals in a match',
          values: all(r.ownGoalHatTrickPenalty),
          source: 'manual',
        },
        { action: 'Penalty missed', values: fromPositional(r.penaltyMissedPenalty), source: 'auto' },
        { action: 'Penalty conceded', values: fromPositional(r.penaltyConcededPenalty), source: 'auto' },
        {
          action: 'Error leading to goal',
          note: 'mistake directly causes a goal',
          values: fromPositional(r.errorLeadingToGoalPenalty),
          source: 'auto',
        },
        {
          action: 'Man of the Match',
          note: 'highest match rating, awarded automatically',
          values: fromPositional(r.motmBonus),
          source: 'auto',
        },
      ],
    },
  ];
}

function Value({ v }: { v: number | null }) {
  if (v === null) {
    return (
      <Typography component="span" color="text.secondary" sx={{ opacity: 0.4 }}>
        —
      </Typography>
    );
  }
  return (
    <Typography
      component="span"
      sx={{
        fontWeight: 800,
        fontVariantNumeric: 'tabular-nums',
        color: v < 0 ? 'error.main' : 'primary.main',
      }}
    >
      {v > 0 ? '+' : ''}
      {v}
    </Typography>
  );
}

export default function RulesPage() {
  const [rules, setRules] = useState<ScoringRulesPayload | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [squad, setSquad] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    fetch('/api/rules')
      .then((r) => r.json())
      .then((d) => {
        setRules(d.rules);
        setVersion(d.version);
        setSquad(d.squadRules);
      });
  }, []);

  if (!rules) {
    return (
      <AppShell>
        <Skeleton variant="rounded" height={500} />
      </AppShell>
    );
  }

  const groups = buildRows(rules);

  return (
    <AppShell>
      <Box sx={{ mb: 3 }}>
        <Typography variant="overline" sx={{ color: 'primary.main' }}>
          Scoring rules {version ? `· version ${version}` : ''}
        </Typography>
        <Typography variant="h4" sx={{ mt: 0.5 }}>
          How points are earned
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 1, maxWidth: 720 }}>
          Points come from match actions only — there are none for minutes played. A dash means the
          action earns nothing for that position.
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', gap: 1.5, mb: 3, flexWrap: 'wrap' }}>
        {POSITIONS.map((p) => (
          <Box key={p} sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
            <PositionChip position={p} />
            <Typography variant="body2" color="text.secondary">
              {{ GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' }[p]}
            </Typography>
          </Box>
        ))}
      </Box>

      {groups.map((group) => (
        <Box key={group.group} sx={{ mb: 3 }}>
          <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            {group.group}
          </Typography>
          <Paper className="scroll-x">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ minWidth: 170 }}>Action</TableCell>
                  {POSITIONS.map((p) => (
                    <TableCell key={p} align="center" sx={{ width: 62 }}>
                      {p}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {group.rows.map((row) => (
                  <TableRow key={row.action} hover>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Typography sx={{ fontWeight: 600 }}>{row.action}</Typography>
                        {row.source === 'manual' && (
                          <Box
                            component="span"
                            sx={{
                              px: 0.7,
                              py: 0.15,
                              borderRadius: 0.8,
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              letterSpacing: '0.06em',
                              color: 'warning.main',
                              bgcolor: 'rgba(240,180,41,0.12)',
                              border: '1px solid rgba(240,180,41,0.3)',
                            }}
                          >
                            ENTERED BY HAND
                          </Box>
                        )}
                      </Box>
                      {row.note && (
                        <Typography variant="caption" color="text.secondary">
                          {row.note}
                        </Typography>
                      )}
                    </TableCell>
                    {POSITIONS.map((p) => (
                      <TableCell key={p} align="center">
                        <Value v={row.values[p]} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        </Box>
      ))}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Paper sx={{ p: 2.5 }}>
          <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            Captaincy
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Captain</strong> scores {rules.captainMultiplier}x and{' '}
            <strong>vice-captain</strong> {rules.viceCaptainMultiplier}x — applied to everything
            above, including negatives.
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Both are fixed for the season once locked in. They can only change if the player is
            ruled out for the season through injury.
          </Typography>
        </Paper>

        <Paper sx={{ p: 2.5 }}>
          <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            Squad composition
          </Typography>
          {squad && (
            <Box component="ul" sx={{ m: 0, pl: 2.5, '& li': { mb: 0.4 } }}>
              <li>
                <Typography variant="body2">
                  {squad.minPlayers}–{squad.maxPlayers} players, {squad.purse} Cr purse
                </Typography>
              </li>
              <li>
                <Typography variant="body2">
                  Minimum {squad.minGK} GK, {squad.minDEF} DEF, {squad.minMID} MID, {squad.minFWD}{' '}
                  FWD
                </Typography>
              </li>
              <li>
                <Typography variant="body2">
                  Minimum {squad.minPerLeague} from each of La Liga and the Premier League
                </Typography>
              </li>
              <li>
                <Typography variant="body2">
                  Maximum {squad.maxPerClub} players from any one club
                </Typography>
              </li>
              <li>
                <Typography variant="body2">
                  Under {squad.disqualifyBelow} players means disqualification
                </Typography>
              </li>
            </Box>
          )}
        </Paper>
      </Box>

      <Typography variant="caption" color="text.secondary" sx={{ mt: 3, display: 'block' }}>
        Every action above is calculated automatically from match data. Only an own-goal hat-trick
        needs confirming by hand, because the &minus;30 is severe enough to warrant it.
      </Typography>
    </AppShell>
  );
}
