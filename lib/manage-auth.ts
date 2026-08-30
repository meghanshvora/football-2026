import type { NextRequest } from 'next/server';

export const MANAGE_TOKEN_HEADER = 'x-league-token';

/**
 * Single shared token, sent as a header by the Manage page. This is a private
 * five-team league, so a shared secret is the right weight — but it does mean
 * anyone holding the token can rerun a sync and set captains, so keep it out of
 * group chats and rotate it in Vercel if it leaks.
 */
export function isManageAuthorized(request: NextRequest): boolean {
  const expected = process.env.LEAGUE_ADMIN_TOKEN;
  if (!expected) return false;
  const provided = request.headers.get(MANAGE_TOKEN_HEADER);
  if (!provided || provided.length !== expected.length) return false;
  // Constant-time-ish compare; lengths already match.
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
}

export function manageTokenConfigured(): boolean {
  return Boolean(process.env.LEAGUE_ADMIN_TOKEN);
}
