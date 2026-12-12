import { cachedJson } from '@/lib/http';
import { getLatestScoringRules } from '@/lib/aggregation';
import { SQUAD_RULES } from '@/lib/audit';

// Without this the route is rendered once at build time and never re-reads
// the rules after a rescoring.
export const dynamic = 'force-dynamic';

export async function GET() {
  const { version, rules } = await getLatestScoringRules();
  return cachedJson({ version, rules, squadRules: SQUAD_RULES });
}
