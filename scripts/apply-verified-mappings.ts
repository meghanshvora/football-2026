import { loadEnvLocal } from './load-env';
loadEnvLocal();

const MAPPINGS = [
  { name: 'Andrei Radu', pitchId: 'p_3dDD9t' },
  { name: 'Rodri', pitchId: 'p_0Qmeai' },
];

async function main() {
  const { getDb } = await import('../lib/db');
  const { COLLECTIONS } = await import('../lib/collections');
  const db = await getDb();
  for (const m of MAPPINGS) {
    const r = await db.collection(COLLECTIONS.players).updateOne({ name: m.name, pitchId: null }, { $set: { pitchId: m.pitchId } });
    console.log(m.name, r.modifiedCount ? `-> ${m.pitchId}` : '(skip)');
  }
  const mapped = await db.collection(COLLECTIONS.players).countDocuments({ pitchId: { $ne: null } });
  const unmapped = await db.collection(COLLECTIONS.players).countDocuments({ pitchId: null });
  console.log(`mapped ${mapped}, unmapped ${unmapped}`);
}
main().catch(console.error);
