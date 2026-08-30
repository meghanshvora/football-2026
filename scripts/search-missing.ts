import { loadEnvLocal } from './load-env';
loadEnvLocal();

const SEARCH = ['doku', 'timber', 'jackson', 'caicedo', 'martinez emi', 'sorloth', 'endrick', 'de jong', 'dominguez', 'luque', 'palestra', 'guimaraes', 'rodri'];

async function main() {
  const { getAppConfig, fetchMatchPlayerStats } = await import('../lib/pitch-api');
  const config = await getAppConfig();
  const base = process.env.PITCH_API_BASE_URL ?? 'https://api.pitchapi.dev';
  const key = process.env.PITCH_API_KEY!;
  const seen = new Set<string>();

  for (const leagueId of [config.premierLeagueId, config.laLigaLeagueId]) {
    const res = await fetch(`${base}/v1/leagues/${leagueId}/matches?season=${encodeURIComponent(config.season)}`, { headers: { 'X-API-KEY': key } });
    const finished = (await res.json()).data?.matches?.filter((m: { status: string }) => m.status === 'finished') ?? [];
    for (const m of finished) {
      const rows = await fetchMatchPlayerStats(m.id);
      const teams = new Map([[m.home_team.id, m.home_team.name], [m.away_team.id, m.away_team.name]] as [string,string][]);
      for (const row of rows) {
        const n = row.player.name.toLowerCase();
        for (const s of SEARCH) {
          if (n.includes(s.replace(' ', '')) || n.includes(s)) {
            const line = `${row.player.name}|${row.player.id}|${teams.get(row.team_id)}|${m.id}`;
            if (!seen.has(line)) { seen.add(line); console.log(line); }
          }
        }
      }
    }
  }
}
main().catch(console.error);
