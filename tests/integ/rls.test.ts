// RLS de todas las tablas de `public`, con la lista sacada de Postgres (no escrita a mano).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { publicTables, withPg } from "../support/db";
import { MINIMAL_ROWS, insertRow, keyOf, touchOf } from "../support/tables";
import { anonClient, createTestUser, deleteTestUser, type TestUser } from "../support/users";

const TABLES = await publicTables();

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("rls-a"), createTestUser("rls-b")]);
});
afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

describe("esquema (CA-35, CA-36)", () => {
  it("hay tablas que probar", () => {
    expect(TABLES.length).toBeGreaterThanOrEqual(37);
  });

  it("cada tabla tiene su fila mínima en tests/support/tables.ts", () => {
    expect(TABLES.filter((t) => !MINIMAL_ROWS[t])).toEqual([]);
    expect(Object.keys(MINIMAL_ROWS).filter((t) => !TABLES.includes(t))).toEqual([]);
  });

  it("todas tienen RLS, user_id con FK en cascada y solo la política de propietario", async () => {
    const problems = await withPg(async (c) => {
      const { rows } = await c.query<{ name: string; rls: boolean; user_id: string | null; fk: string | null; policies: string[] }>(`
        select c.relname as name,
               c.relrowsecurity as rls,
               (select format_type(a.atttypid, a.atttypmod) || case when a.attnotnull then ' not null' else '' end
                  from pg_attribute a where a.attrelid = c.oid and a.attname = 'user_id' and not a.attisdropped) as user_id,
               (select f.confdeltype::text from pg_constraint f
                  join pg_attribute a on a.attrelid = f.conrelid and a.attnum = any (f.conkey)
                 where f.conrelid = c.oid and f.contype = 'f' and a.attname = 'user_id'
                   and f.confrelid = 'auth.users'::regclass) as fk,
               array(select p.policyname || '|' || p.cmd || '|' || array_to_string(p.roles, ',') || '|' || coalesce(p.qual, '') || '|' || coalesce(p.with_check, '')
                       from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r'`);
      const owner = "solo el propietario|ALL|authenticated|(user_id = ( SELECT auth.uid() AS uid))|(user_id = ( SELECT auth.uid() AS uid))";
      return rows.flatMap((r) => {
        const out: string[] = [];
        if (!r.rls) out.push(`${r.name}: sin RLS`);
        if (r.user_id !== "uuid not null") out.push(`${r.name}: user_id es ${r.user_id}`);
        if (r.fk !== "c") out.push(`${r.name}: user_id sin FK en cascada a auth.users`);
        if (r.policies.length !== 1 || r.policies[0] !== owner) out.push(`${r.name}: políticas ${JSON.stringify(r.policies)}`);
        return out;
      });
    });
    expect(problems).toEqual([]);
  });
});

describe.each(TABLES)("RLS de %s (CA-37, CA-38, CA-39)", (table) => {
  // La clave de la fila (id, o la clave compuesta de habit_logs).
  let key: Record<string, unknown>;
  const touch = touchOf(table);
  const columns = keyOf(table).join(", ");
  beforeAll(async () => {
    key = await insertRow(a.db, table);
  });

  it("B no lee, actualiza ni borra lo de A", async () => {
    const read = await b.db.from(table).select(columns).match(key);
    expect(read.error).toBeNull();
    expect(read.data).toEqual([]);

    const update = await b.db.from(table).update(touch).match(key).select(columns);
    expect(update.error).toBeNull();
    expect(update.data).toEqual([]);

    const del = await b.db.from(table).delete().match(key).select(columns);
    expect(del.error).toBeNull();
    expect(del.data).toEqual([]);

    // Sigue ahí, con su clave y sin el cambio de B.
    const still = await a.db.from(table).select("*").match(key).single();
    expect(still.error).toBeNull();
    for (const [column, value] of Object.entries(touch)) expect(String(still.data?.[column])).not.toContain(String(value).slice(0, 10));
  });

  it("B no puede insertar con el user_id de A; sin user_id, la fila es de B", async () => {
    const fields = await MINIMAL_ROWS[table](b.db);
    const forged = await b.db.from(table).insert({ ...fields, user_id: a.id }).select(columns);
    expect(forged.error?.code).toBe("42501");

    const own = await b.db.from(table).insert(await MINIMAL_ROWS[table](b.db)).select("user_id").single();
    expect(own.error).toBeNull();
    expect(own.data?.user_id).toBe(b.id);
  });

  it("sin sesión no se ve ni se inserta nada", async () => {
    const anon = anonClient();
    const read = await anon.from(table).select(columns).match(key);
    expect(read.data ?? []).toEqual([]);
    const insert = await anon.from(table).insert({ user_id: a.id }).select(columns);
    expect(insert.error).not.toBeNull();
  });
});

// Hallazgo de la spec 002 (backlog #4): las FK no pasan por RLS, así que B puede colgar una fila
// suya de un padre de A si conoce su uuid (no ve datos de A, pero la fila se borraría con la de A).
// `it.fails` avisa cuando se arregle: entonces hay que cambiarlo por `it`.
describe("referencias cruzadas por FK", () => {
  it.fails("B no puede crear un tema dentro de una asignatura de A", async () => {
    const { data: subject } = await a.db.from("subjects").insert({ name: "De A" }).select("id").single();
    const { error } = await b.db.from("topics").insert({ subject_id: subject!.id, title: "Colgado" });
    expect(error).not.toBeNull();
  });
});
