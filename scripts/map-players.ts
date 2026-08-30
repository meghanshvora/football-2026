import { loadEnvLocal } from './load-env';

loadEnvLocal();

/**
 * Resolves squad players to Pitch IDs. Unmapped players silently score zero
 * forever, so this reports them loudly rather than exiting quietly.
 *
 * Pass --rebuild to re-walk every finished match first (one request per match).
 * Normally the index is already warm because the season sync fills it.
 */
async function main() {
  const apply = process.argv.includes('--apply');
  const rebuild = process.argv.includes('--rebuild');

  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const { rebuildPlayerIndex, searchIndexedPlayers } = await import('../lib/player-index');
  const db = await getDb();

  if (rebuild) {
    console.log('Rebuilding player index from finished matches...');
    const result = await rebuildPlayerIndex((msg) => console.log(`  ${msg}`));
    console.log(`  scanned ${result.matchesScanned} matches\n`);
  }

  const indexSize = await db.collection(COLLECTIONS.pitchPlayerIndex).countDocuments();
  if (indexSize === 0) {
    console.log('Player index is empty. Re-run with --rebuild.');
    return;
  }
  console.log(`Index holds ${indexSize} players.\n`);

  const players = await db
    .collection(COLLECTIONS.players)
    .find({ pitchId: null })
    .sort({ name: 1 })
    .toArray();

  if (players.length === 0) {
    console.log('All players already mapped.');
    return;
  }

  const resolved: string[] = [];
  const ambiguous: string[] = [];
  const unresolved: string[] = [];

  for (const player of players) {
    const hits = await searchIndexedPlayers(player.name, player.league);

    // Only exact and accent-normalised hits are safe to auto-apply. Surname and
    // substring hits routinely collide (three Rodrigos, two Garcias) so they
    // are surfaced for a human instead of guessed at.
    const confident = hits.length === 1 && (hits[0].method === 'exact' || hits[0].method === 'normalized');

    if (confident) {
      const hit = hits[0];
      if (apply) {
        await db
          .collection(COLLECTIONS.players)
          .updateOne({ _id: player._id }, { $set: { pitchId: hit.id } });
      }
      const note = hit.name === player.name ? '' : ` (Pitch: ${hit.name})`;
      console.log(`${apply ? '✓' : '·'} ${player.name} -> ${hit.id}${note} [${hit.method}]`);
      resolved.push(player.name);
    } else if (hits.length > 0) {
      console.log(`? ${player.name} (${player.league}) — ${hits.length} candidates:`);
      hits.slice(0, 5).forEach((h) => console.log(`    ${h.name} = ${h.id} [${h.method}]`));
      ambiguous.push(player.name);
    } else {
      console.log(`✗ ${player.name} (${player.league}) — no match; likely no minutes played yet`);
      unresolved.push(player.name);
    }
  }

  console.log(
    `\n${apply ? 'Mapped' : 'Would map'} ${resolved.length}, ambiguous ${ambiguous.length}, not found ${unresolved.length}`
  );
  if (ambiguous.length) {
    console.log(`\nNeed a manual pick in /admin/players: ${ambiguous.join(', ')}`);
  }
  if (unresolved.length) {
    console.log(`\nNot in any finished match yet: ${unresolved.join(', ')}`);
  }
  if (!apply) console.log('\nDry run. Re-run with --apply to write.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
