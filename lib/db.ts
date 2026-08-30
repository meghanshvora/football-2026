import { Db, MongoClient } from 'mongodb';

declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

function getUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set');
  }
  return uri;
}

function getDbName(): string {
  return process.env.MONGODB_DB_NAME ?? 'football_auction';
}

/**
 * One client for the whole process, always.
 *
 * The driver pools connections internally, so a single client is both correct
 * and necessary: `getDb()` is called many times per fixture during a sync, and
 * creating a client per call opens hundreds of TLS connections to Atlas. On the
 * free tier that trips the connection limit and surfaces as
 * `MongoServerSelectionError ... tlsv1 alert internal error`. It also leaks
 * connections on Vercel, where the module is reused across invocations.
 *
 * The global is only there so Next's dev-mode hot reload reuses the same
 * client instead of leaking one per recompile.
 */
function getClientPromise(): Promise<MongoClient> {
  if (!global._mongoClientPromise) {
    global._mongoClientPromise = new MongoClient(getUri(), {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10_000,
      retryWrites: true,
    }).connect();
  }
  return global._mongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  return client.db(getDbName());
}
