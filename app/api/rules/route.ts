import { NextResponse } from 'next/server';
import { getLatestScoringRules } from '@/lib/aggregation';
import { SQUAD_RULES } from '@/lib/audit';

export async function GET() {
  const { version, rules } = await getLatestScoringRules();
  return NextResponse.json({ version, rules, squadRules: SQUAD_RULES });
}
