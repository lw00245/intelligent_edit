import { Pool, type QueryResult, type QueryResultRow } from "pg";
import { getPostgresUrl } from "@/lib/server/config";

type DbGlobal = typeof globalThis & {
  __pgPool?: Pool;
};

const g = globalThis as DbGlobal;

function createPool() {
  return new Pool({
    connectionString: getPostgresUrl(),
    max: 10,
    idleTimeoutMillis: 15_000,
  });
}

export function getPool() {
  if (!g.__pgPool) {
    g.__pgPool = createPool();
  }
  return g.__pgPool;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: readonly unknown[] = []
): Promise<QueryResult<T>> {
  const pool = getPool();
  return pool.query<T>(text, params as unknown[]);
}
