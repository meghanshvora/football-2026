import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// Vercel Cron calls this daily; it hands the real work to the GitHub Actions
// Matchday workflow, which has no 60s cap. GitHub's own schedule runs hours
// late near midnight UTC, whereas workflow_dispatch queues immediately.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) {
    console.error('Matchday dispatch skipped: GITHUB_DISPATCH_TOKEN is not set');
    return NextResponse.json({ error: 'Dispatch not configured' }, { status: 500 });
  }

  const res = await fetch(
    'https://api.github.com/repos/meghanshvora/football-2026/actions/workflows/matchday.yml/dispatches',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref: 'main' }),
      cache: 'no-store',
    },
  );

  if (res.status !== 204) {
    console.error('Matchday dispatch failed', res.status, await res.text());
    return NextResponse.json({ error: 'Dispatch failed', status: res.status }, { status: 502 });
  }
  return NextResponse.json({ dispatched: true });
}
