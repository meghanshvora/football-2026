import { cachedJson } from '@/lib/http';
import { getStandingsHistory } from '@/lib/aggregation';

export const dynamic = 'force-dynamic';

export async function GET() {
  return cachedJson(await getStandingsHistory());
}
