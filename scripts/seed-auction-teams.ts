import { ObjectId } from 'mongodb';
import { loadEnvLocal } from './load-env';
import { AUCTION_TEAMS, type AuctionPlayerSpec } from './auction-data';

loadEnvLocal();

async function resolvePlayer(spec: AuctionPlayerSpec, dryRun: boolean) {
  const { searchIndexedPlayers } = await import('../lib/player-index');
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');

  const results = await searchIndexedPlayers(spec.pitchSearchName, spec.league);
  let match = results[0];
  if (spec.clubHint && results.length > 1) {
    const hinted = results.find((r) =>
      r.name.toLowerCase().includes(spec.clubHint!.toLowerCase())
    );
    if (hinted) match = hinted;
  }

  const mapping = {
    label: spec.label,
    pitchSearchName: spec.pitchSearchName,
    pitchId: match?.id ?? null,
    resolvedName: match?.name ?? null,
    league: spec.league,
    position: spec.position,
    price: spec.price ?? 0,
    clubHint: spec.clubHint ?? null,
    status: match ? 'found' : 'NOT FOUND',
  };

  if (dryRun || !match) return mapping;

  const db = await getDb();
  const clubs = await db.collection(COLLECTIONS.clubs).find({ league: spec.league }).toArray();
  const club =
    clubs.find((c) => spec.clubHint && c.name.toLowerCase().includes(spec.clubHint.toLowerCase())) ??
    clubs[0];

  if (!club) {
    return { ...mapping, status: 'NO CLUB IN DB' };
  }

  const existing = await db.collection(COLLECTIONS.players).findOne({
    $or: [{ pitchId: match.id }, { name: spec.label }],
  });

  let playerId: ObjectId;
  if (existing) {
    playerId = existing._id;
    await db.collection(COLLECTIONS.players).updateOne(
      { _id: existing._id },
      {
        $set: {
          pitchId: match.id,
          name: spec.label,
          clubId: club._id,
          league: spec.league,
          position: spec.position,
        },
      }
    );
  } else {
    const inserted = await db.collection(COLLECTIONS.players).insertOne({
      pitchId: match.id,
      name: spec.label,
      clubId: club._id,
      league: spec.league,
      position: spec.position,
    });
    playerId = inserted.insertedId;
  }

  return { ...mapping, playerId, status: 'inserted' };
}

async function insertPlayerLocal(spec: AuctionPlayerSpec): Promise<{
  label: string;
  pitchSearchName: string;
  pitchId: string | null;
  resolvedName: string;
  status: string;
  playerId?: ObjectId;
  league: string;
  position: string;
  price: number;
  clubHint: string | null;
}> {
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const db = await getDb();

  const clubs = await db.collection(COLLECTIONS.clubs).find({ league: spec.league }).toArray();
  const club =
    clubs.find((c) => spec.clubHint && c.name.toLowerCase().includes(spec.clubHint.toLowerCase())) ??
    clubs[0];

  if (!club) {
    return {
      label: spec.label,
      pitchSearchName: spec.pitchSearchName,
      pitchId: null,
      resolvedName: spec.pitchSearchName,
      status: 'NO CLUB IN DB',
      league: spec.league,
      position: spec.position,
      price: spec.price ?? 0,
      clubHint: spec.clubHint ?? null,
    };
  }

  const existing = await db.collection(COLLECTIONS.players).findOne({ name: spec.label });
  if (existing) {
    return {
      label: spec.label,
      pitchSearchName: spec.pitchSearchName,
      pitchId: existing.pitchId,
      resolvedName: spec.pitchSearchName,
      status: 'exists',
      playerId: existing._id,
      league: spec.league,
      position: spec.position,
      price: spec.price ?? 0,
      clubHint: spec.clubHint ?? null,
    };
  }

  const inserted = await db.collection(COLLECTIONS.players).insertOne({
    pitchId: null,
    name: spec.label,
    clubId: club._id,
    league: spec.league,
    position: spec.position,
  });

  return {
    label: spec.label,
    pitchSearchName: spec.pitchSearchName,
    pitchId: null,
    resolvedName: spec.pitchSearchName,
    status: 'inserted-local',
    playerId: inserted.insertedId,
    league: spec.league,
    position: spec.position,
    price: spec.price ?? 0,
    clubHint: spec.clubHint ?? null,
  };
}

async function seedTeam(
  teamSpec: (typeof AUCTION_TEAMS)[number],
  dryRun: boolean,
  playerIds: Map<string, ObjectId>
) {
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const db = await getDb();

  if (dryRun) {
    return { team: teamSpec.name, dryRun: true };
  }

  let team = await db.collection(COLLECTIONS.fantasyTeams).findOne({ name: teamSpec.name });
  let teamId: ObjectId;
  if (team) {
    teamId = team._id;
    await db.collection(COLLECTIONS.fantasyTeams).updateOne(
      { _id: teamId },
      { $set: { owners: teamSpec.owners } }
    );
    await db.collection(COLLECTIONS.squadEntries).deleteMany({ teamId });
  } else {
    const inserted = await db.collection(COLLECTIONS.fantasyTeams).insertOne({
      name: teamSpec.name,
      owners: teamSpec.owners,
      purseSpent: 0,
    });
    teamId = inserted.insertedId;
  }

  let purseSpent = 0;
  for (const spec of teamSpec.players) {
    const playerId = playerIds.get(spec.label);
    if (!playerId) continue;
    const price = spec.price ?? 0;
    purseSpent += price;
    await db.collection(COLLECTIONS.squadEntries).insertOne({
      teamId,
      playerId,
      price,
      isCaptain: false,
      isViceCaptain: false,
      isActive: true,
    });
  }

  await db.collection(COLLECTIONS.fantasyTeams).updateOne({ _id: teamId }, { $set: { purseSpent } });
  return { team: teamSpec.name, teamId: teamId.toString(), players: teamSpec.players.length, purseSpent };
}

async function resetAuctionData() {
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const db = await getDb();
  await db.collection(COLLECTIONS.squadEntries).deleteMany({});
  await db.collection(COLLECTIONS.fantasyTeams).deleteMany({});
  await db.collection(COLLECTIONS.players).deleteMany({});
  console.log('Cleared existing teams, squads, and players.');
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const apply = process.argv.includes('--apply');
  const applyLocal = process.argv.includes('--apply-local');
  const reset = process.argv.includes('--reset') || apply || applyLocal;

  if (!dryRun && !apply && !applyLocal) {
    console.log('Usage: tsx scripts/seed-auction-teams.ts --dry-run | --apply | --apply-local');
    process.exit(1);
  }

  if (reset && !dryRun) {
    await resetAuctionData();
  }

  const allMappings = [];
  const playerIds = new Map<string, ObjectId>();

  for (const team of AUCTION_TEAMS) {
    console.log(`\n=== ${team.name} ===`);
    for (const spec of team.players) {
      let mapping;
      if (applyLocal) {
        mapping = await insertPlayerLocal(spec);
        if (mapping.playerId) playerIds.set(spec.label, mapping.playerId);
      } else {
        mapping = await resolvePlayer(spec, dryRun);
        if ('playerId' in mapping && mapping.playerId instanceof ObjectId) {
          playerIds.set(spec.label, mapping.playerId);
        }
      }
      allMappings.push(mapping);
      console.log(
        `${String(mapping.status).padEnd(12)} | ${spec.label.padEnd(24)} -> ${mapping.resolvedName ?? spec.pitchSearchName} (Pitch ${mapping.pitchId ?? 'pending'})`
      );
    }
  }

  if (apply || applyLocal) {
    for (const team of AUCTION_TEAMS) {
      const result = await seedTeam(team, false, playerIds);
      console.log('Team seeded:', result);
    }
  }

  const notFound = allMappings.filter((m) => m.status === 'NOT FOUND');
  if (notFound.length) {
    console.log('\n⚠ Could not resolve:', notFound.map((m) => m.label).join(', '));
  }

  console.log('\nDone.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
