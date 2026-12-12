'use client';

import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { teamColor } from '@/app/theme';
import { TeamDot } from '@/components/Bits';
import { formatMatchday, shortMatchday } from '@/lib/rounds';

export type History = {
  rounds: string[];
  teams: Array<{ teamId: string; name: string; perRound: number[]; cumulative: number[] }>;
  winners: Array<{ round: string; teamName: string; points: number }>;
};

// Drawn in an abstract coordinate space and scaled by the viewBox, so the chart
// fits any width without recalculating on resize.
const W = 1000;
const H = 320;
const PAD = { top: 16, right: 16, bottom: 28, left: 44 };

export default function StandingsHistory({ history }: { history: History }) {
  const { rounds, teams, winners } = history;

  // A single gameweek is a dot, not a trend — not worth the space.
  if (rounds.length < 2 || teams.length === 0) return null;

  const max = Math.max(
    1,
    ...teams.flatMap((t) => t.cumulative)
  );
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const x = (i: number) => PAD.left + (rounds.length === 1 ? 0 : (i / (rounds.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;

  // Four gridlines is enough to read a value off without crowding the plot.
  const ticks = Array.from({ length: 5 }, (_, i) => Math.round((max / 4) * i));

  return (
    <Paper sx={{ p: { xs: 1.75, md: 2.5 }, mb: 2 }}>
      <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>
        Season so far
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Cumulative points after each League and Europe matchday.
      </Typography>

      <Box sx={{ width: '100%' }}>
        <Box
          component="svg"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          sx={{ width: '100%', height: { xs: 200, md: 300 }, display: 'block', overflow: 'visible' }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="rgba(255,255,255,0.07)"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={y(t) + 4}
                textAnchor="end"
                fill="#8c97a5"
                fontSize={11}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {t}
              </text>
            </g>
          ))}

          {rounds.map((r, i) => (
            <text key={r} x={x(i)} y={H - 8} textAnchor="middle" fill="#8c97a5" fontSize={11}>
              {shortMatchday(r)}
            </text>
          ))}

          {teams.map((t) => {
            const color = teamColor(t.name);
            const points = t.cumulative.map((v, i) => `${x(i)},${y(v)}`).join(' ');
            return (
              <g key={t.teamId}>
                <polyline
                  points={points}
                  fill="none"
                  stroke={color}
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
                {t.cumulative.map((v, i) => (
                  <circle key={i} cx={x(i)} cy={y(v)} r={3} fill={color} />
                ))}
              </g>
            );
          })}
        </Box>
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mt: 1.5 }}>
        {teams.map((t) => (
          <Box key={t.teamId} sx={{ display: 'flex', alignItems: 'center', gap: 0.7 }}>
            <TeamDot teamName={t.name} />
            <Typography variant="caption" sx={{ color: teamColor(t.name), fontWeight: 700 }}>
              {t.name}
            </Typography>
          </Box>
        ))}
      </Box>

      <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mt: 2.5, mb: 1 }}>
        Matchday winners
      </Typography>
      <Box
        sx={{
          display: 'grid',
          gap: 0.75,
          gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(5, 1fr)' },
        }}
      >
        {winners.map((w) => (
          <Box
            key={w.round}
            sx={{
              p: 1,
              borderRadius: 1.5,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'rgba(255,255,255,0.02)',
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {formatMatchday(w.round)}
            </Typography>
            <Typography
              variant="body2"
              sx={{ fontWeight: 700, color: teamColor(w.teamName) }}
              noWrap
            >
              {w.teamName}
            </Typography>
            <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 700 }}>
              {w.points.toFixed(1)} pts
            </Typography>
          </Box>
        ))}
      </Box>
    </Paper>
  );
}
