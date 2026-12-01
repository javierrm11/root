// Server Actions contra el Supabase local, con la sesión sin cookies del MCP y el cron
// (runAsUser): requireUser() y mutate() corren tal cual, sin mockear next/headers ni next/cache.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteRow, setFlag } from "@/features/common/actions";
import { saveContentIdea } from "@/features/contenido/actions";
import { deleteSubject, saveSubject } from "@/features/estudios/actions";
import { saveRoutine } from "@/features/gym/actions";
import { createHabit, createInboxItem } from "@/features/hoy/actions";
import { logHours, saveClient } from "@/features/proyectos/actions";
import { runAsUser } from "@/lib/supabase/owner";
import { expectRedirect, form } from "../support/next";
import { insertMinimal } from "../support/tables";
import { createTestUser, deleteTestUser, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("act-a"), createTestUser("act-b")]);
});
afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

const as = <T>(user: TestUser, fn: () => Promise<T>) => runAsUser(user.email, fn);
const rows = async (user: TestUser, table: string, column: string, value: string) =>
  (await user.db.from(table).select("*").eq(column, value)).data ?? [];

describe("camino feliz por módulo (CA-41)", () => {
  it("Hoy: createInboxItem", async () => {
    expect(await as(a, () => createInboxItem(form({ content: "Comprar café" })))).toBeUndefined();
    expect(await rows(a, "inbox_items", "content", "Comprar café")).toHaveLength(1);
  });

  it("Estudios: saveSubject", async () => {
    expect(await as(a, () => saveSubject(null, form({ name: "Álgebra" })))).toBeUndefined();
    expect(await rows(a, "subjects", "name", "Álgebra")).toHaveLength(1);
  });

  it("Proyectos: saveClient y logHours", async () => {
    expect(await as(a, () => saveClient(null, form({ name: "ACME" })))).toBeUndefined();
    expect(await rows(a, "clients", "name", "ACME")).toHaveLength(1);

    const project = await insertMinimal(a.db, "projects");
    expect(await as(a, () => logHours(form({ project_id: project.id, hours: "2,5" })))).toBeUndefined();
    const entries = await rows(a, "time_entries", "project_id", project.id);
    expect(entries.map((e) => Number(e.hours))).toEqual([2.5]);
  });

  it("Contenido: saveContentIdea", async () => {
    expect(await as(a, () => saveContentIdea(null, form({ title: "Idea" })))).toBeUndefined();
    expect(await rows(a, "content_ideas", "title", "Idea")).toHaveLength(1);
  });

  it("Gym: saveRoutine", async () => {
    expect(await as(a, () => saveRoutine(null, form({ name: "Pierna" })))).toBeUndefined();
    expect(await rows(a, "routines", "name", "Pierna")).toHaveLength(1);
  });
});

describe("validación por módulo (CA-42)", () => {
  const cases: Array<[string, () => Promise<unknown>, string]> = [
    ["createInboxItem", () => createInboxItem(form({ content: " " })), "Escribe algo"],
    ["saveSubject", () => saveSubject(null, form({ name: "" })), "Ponle un nombre a la asignatura"],
    ["saveClient", () => saveClient(null, form({ name: "" })), "Ponle un nombre al cliente"],
    ["saveContentIdea", () => saveContentIdea(null, form({ title: "" })), "Escribe la idea"],
    ["saveRoutine", () => saveRoutine(null, form({ name: "" })), "Ponle un nombre a la rutina"],
    ["logHours", () => logHours(form({ project_id: "x", hours: "25" })), "Elige proyecto y unas horas entre 0 y 24"],
  ];

  it.each(cases)("%s devuelve el error y no crea nada", async (_, action, message) => {
    const user = await createTestUser("val");
    try {
      expect(await as(user, action)).toEqual({ error: message });
      for (const table of ["inbox_items", "subjects", "clients", "content_ideas", "routines", "time_entries"]) {
        expect((await user.db.from(table).select("id")).data, table).toEqual([]);
      }
    } finally {
      await deleteTestUser(user);
    }
  });
});

describe("upsert, borrado y flags (CA-43, CA-44)", () => {
  it("upsert edita, y B no pisa lo de A", async () => {
    const { id } = await insertMinimal(a.db, "clients");
    await as(a, () => saveClient(id, form({ name: "Nombre nuevo" })));
    expect((await a.db.from("clients").select("name").eq("id", id).single()).data?.name).toBe("Nombre nuevo");
    expect(await as(b, () => saveClient(id, form({ name: "De B" })))).toBeUndefined();
    expect((await a.db.from("clients").select("name").eq("id", id).single()).data?.name).toBe("Nombre nuevo");
    expect((await b.db.from("clients").select("id")).data).toEqual([]);
  });

  it("deleteRow borra lo propio, no lo ajeno, y rechaza otras tablas", async () => {
    const mine = await insertMinimal(a.db, "inbox_items");
    const other = await insertMinimal(a.db, "inbox_items");
    expect(await as(a, () => deleteRow("inbox_items", mine.id))).toBeUndefined();
    expect(await rows(a, "inbox_items", "id", mine.id)).toEqual([]);
    expect(await as(b, () => deleteRow("inbox_items", other.id))).toBeUndefined();
    expect(await rows(a, "inbox_items", "id", other.id)).toHaveLength(1);
    expect(await as(a, () => deleteRow("subjects" as never, other.id))).toEqual({ error: "Tabla no permitida" });
    expect(await as(a, () => deleteRow("flashcards" as never, other.id))).toEqual({ error: "Tabla no permitida" });
  });

  it("setFlag marca la fila y rechaza otras tablas", async () => {
    const { id } = await insertMinimal(a.db, "agenda_items");
    expect(await as(a, () => setFlag("agenda_items", id, true))).toBeUndefined();
    expect((await a.db.from("agenda_items").select("done").eq("id", id).single()).data?.done).toBe(true);
    expect(await as(a, () => setFlag("subjects" as never, id, true))).toEqual({ error: "Tabla no permitida" });
  });
});

describe("rutas de archivo, errores de Postgres y redirect (CA-45, CA-46)", () => {
  it("una portada en la carpeta de otro usuario se ignora", async () => {
    await as(a, () => saveSubject(null, form({ name: "Con portada ajena", file_path: `${b.id}/covers/x.png` })));
    const [subject] = await rows(a, "subjects", "name", "Con portada ajena");
    expect(subject.cover_path).toBeNull();
  });

  it("un check de Postgres vuelve como { error } sin lanzar", async () => {
    const result = await as(a, () => createHabit(form({ name: "x".repeat(81) })));
    expect(result).toMatchObject({ error: expect.stringContaining("habits_name_check") });
  });

  it("deleteSubject borra y redirige a /estudios", async () => {
    const { id } = await insertMinimal(a.db, "subjects");
    await expectRedirect(as(a, () => deleteSubject(id)), "/estudios");
    expect(await rows(a, "subjects", "id", id)).toEqual([]);
  });
});
