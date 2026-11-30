// Postgres directo (solo para leer el catálogo: tablas, políticas y enums).
import pg from "pg";

export async function withPg<T>(fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** Tablas del esquema public (las que expone la API). */
export const publicTables = () =>
  withPg(async (c) => {
    const { rows } = await c.query<{ name: string }>(
      "select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by 1",
    );
    return rows.map((r) => r.name);
  });
