// Empleo (spec 016): guardar ofertas por MCP (sin repetir, con tope y todo o nada), valorar el encaje, el CV adaptado en PDF,
// el guion de llamada, la lectura para Claude, las cuentas separadas, lo que hace el usuario en la app (estado, borrar, añadir
// a mano) y qué pasa con una valoración cuando cambia el CV. Los avisos de Claude y el cron no hacen falta aquí.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { deleteResume, saveResume } from "@/features/curriculum/actions";
import { NO_RESUME } from "@/features/curriculum/input";
import { addOffer, deleteOffer, setOfferStatus } from "@/features/empleo/actions";
import { isMatchStale } from "@/features/empleo/logic";
import { getOffer, getOffersScreen } from "@/features/empleo/offers";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { todayISO } from "@/lib/dates";
import { FILES_BUCKET } from "@/lib/env";
import { runAsUser } from "@/lib/supabase/owner";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

// Cada test usa su usuario: así los avisos, los archivos y el CV (solo hay uno por cuenta) no se mezclan.
const users: TestUser[] = [];
async function newUser(prefix = "empleo") {
  const user = await createTestUser(prefix);
  users.push(user);
  await quietOff(user);
  return user;
}
afterAll(async () => {
  await Promise.all(users.map((u) => deleteTestUser(u)));
});

type Out = Record<string, unknown>;
type Saved = { id: string; titulo: string; empresa: string };
type Row = {
  id: string;
  user_id: string;
  title: string;
  company: string;
  source: string;
  status: string;
  dedupe_key: string;
  url: string | null;
  location: string | null;
  salary: string | null;
  description: string | null;
  contact: string | null;
  posted_on: string | null;
  match_score: number | null;
  match_verdict: string | null;
  match_summary: string | null;
  match_fits: unknown;
  match_gaps: unknown;
  match_mismatch: unknown;
  match_advice: string | null;
  rated_at: string | null;
  rated_resume_at: string | null;
  cv_path: string | null;
  cv_letter: string | null;
  cv_at: string | null;
  call_script: string | null;
  call_script_at: string | null;
  created_at: string;
};

const PDF = readFileSync("tests/e2e/fixtures/boletin.pdf");
const NOT_FOUND = { error: "Oferta no encontrada" };
const uid = () => randomUUID().slice(0, 8);

function call(user: TestUser, name: string, args: Record<string, unknown> = {}) {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la herramienta ${name}`);
  return runAsUser(user.email, () => tool.run(tool.input.parse(args))) as Promise<Out>;
}

/** Lo que devuelve la herramienta cuando falla: su `error`, o el mensaje de la validación si la rechaza antes. */
async function failure(user: TestUser, name: string, args: Record<string, unknown>) {
  const settled = await call(user, name, args).then(
    (out) => out,
    (error: unknown) => ({ error: error instanceof Error ? error.message : String(error) }),
  );
  expect(settled, `${name} debía fallar`).toHaveProperty("error");
  return String(settled.error);
}

// ─── Datos de prueba ────────────────────────────────────────────

/** Una oferta válida (con URL única, para que no choque con otras). */
const offerInput = (fields: Record<string, unknown> = {}) => ({
  titulo: `Oferta ${uid()}`,
  empresa: "Acme",
  fuente: "linkedin",
  url: `https://jobs.example.com/${uid()}`,
  ...fields,
});
async function saveOffers(user: TestUser, offers: Array<Record<string, unknown>>) {
  const out = await call(user, "guardar_ofertas", { ofertas: offers });
  expect(out.error, JSON.stringify(out)).toBeUndefined();
  return out as { guardadas: Saved[]; omitidas: Array<{ titulo: string; empresa: string }>; mensaje: string };
}
async function saveOne(user: TestUser, fields: Record<string, unknown> = {}) {
  return (await saveOffers(user, [offerInput(fields)])).guardadas[0];
}

const rating = (id: string, fields: Record<string, unknown> = {}) => ({
  id,
  encaje: 82,
  veredicto: "adaptar",
  resumen: "Encaja bien en backend; le falta experiencia con Docker.",
  cuadra: ["Node.js y TypeScript", "Proyectos con pagos"],
  falta: [{ texto: "Docker en producción", gravedad: "bloquea" }],
  no_cuadra: ["Presencial en Barcelona"],
  consejo: "Matiza el proyecto de la tienda online.",
  ...fields,
});

const cvInput = (fields: Record<string, unknown> = {}) => ({
  nombre: "Ana Pérez",
  titular: "Desarrolladora web",
  contacto: ["ana@example.com", "Madrid"],
  resumen: "Desarrolladora con tres años de experiencia en backend.",
  experiencia: [{ puesto: "Desarrolladora backend", empresa: "Ñandú Software", periodo: "2022 - 2024", puntos: ["Redujo el coste de la nube un 30 %"] }],
  ...fields,
});

/** Sube el PDF como lo hace el navegador y lo guarda con la acción: el usuario ya tiene CV. */
async function withResume(user: TestUser) {
  const path = `${user.id}/curriculum/${randomUUID()}-cv.pdf`;
  const { error } = await user.db.storage.from(FILES_BUCKET).upload(path, PDF, { contentType: "application/pdf" });
  if (error) throw error;
  const fd = new FormData();
  fd.set("file_path", path);
  fd.set("file_name", "cv.pdf");
  fd.set("file_size", String(PDF.length));
  fd.set("file_mime", "application/pdf");
  expect(await runAsUser(user.email, () => saveResume(fd))).toBeUndefined();
}

// ─── Lecturas directas con el cliente del usuario (RLS aplica igual) ──────

const row = async (user: TestUser, id: string) => (await user.db.from("job_offers").select("*").eq("id", id).maybeSingle()).data as Row | null;
const rowCount = async (user: TestUser) => (await user.db.from("job_offers").select("id", { count: "exact", head: true })).count;
const notices = async (user: TestUser) => (await user.db.from("notifications").select("kind, title, body, url").order("created_at")).data ?? [];
const files = async (user: TestUser) => ((await user.db.storage.from(FILES_BUCKET).list(`${user.id}/ofertas`)).data ?? []).map((f) => f.name).sort();
const download = async (user: TestUser, path: string) => {
  const { data, error } = await user.db.storage.from(FILES_BUCKET).download(path);
  return { error, bytes: data ? Buffer.from(await data.arrayBuffer()) : null };
};
const resumeUploadedAt = async (user: TestUser) => ((await user.db.from("resumes").select("uploaded_at").maybeSingle()).data?.uploaded_at ?? null) as string | null;

/** Inserta muchas ofertas de relleno de golpe, sin pasar por la herramienta. */
async function fill(user: TestUser, n: number, fields: (i: number) => Record<string, unknown> = () => ({})) {
  const rows = Array.from({ length: n }, (_, i) => ({ title: `Relleno ${i}`, company: "Acme", source: "otro", dedupe_key: `relleno|${i}`, ...fields(i) }));
  const { error } = await user.db.from("job_offers").insert(rows);
  if (error) throw new Error(`No se pudo rellenar: ${error.message}`);
}

// ─── CA-10 a CA-13: guardar_ofertas ─────────────────────────────

describe("guardar_ofertas: crear (CA-10)", () => {
  it("CA-10: guarda 3 ofertas (linkedin, infojobs y correo sin URL) como «nueva» y sin valorar, devuelve sus ids y crea un solo aviso", async () => {
    const user = await newUser();
    const [first, second, third] = [offerInput({ fuente: "linkedin" }), offerInput({ fuente: "infojobs" }), offerInput({ fuente: "correo", url: undefined, ubicacion: "Madrid · híbrido" })];

    const out = await saveOffers(user, [first, second, third]);
    expect(out.guardadas).toHaveLength(3);
    expect(out.guardadas.map((g) => g.titulo)).toEqual([first.titulo, second.titulo, third.titulo]);
    for (const saved of out.guardadas) expect(saved).toEqual({ id: expect.any(String), titulo: expect.any(String), empresa: "Acme" });
    expect(out.omitidas).toEqual([]);
    expect(typeof out.mensaje).toBe("string");

    for (const [i, expected] of [first, second, third].entries()) {
      const saved = (await row(user, out.guardadas[i].id))!;
      expect(saved).toMatchObject({
        user_id: user.id,
        title: expected.titulo,
        company: "Acme",
        source: expected.fuente,
        status: "nueva",
        url: expected.url ?? null,
        match_score: null,
        match_verdict: null,
        match_summary: null,
        rated_at: null,
        rated_resume_at: null,
        cv_path: null,
        cv_letter: null,
        call_script: null,
      });
      expect(saved.dedupe_key.length).toBeGreaterThan(0);
    }
    expect((await row(user, out.guardadas[2].id))!.location).toBe("Madrid · híbrido");
    expect(new Set((await user.db.from("job_offers").select("dedupe_key")).data!.map((r) => r.dedupe_key)).size).toBe(3);

    // Un solo aviso para las tres, con enlace a la lista.
    const sent = await notices(user);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: "claude", url: "/empleo/ofertas" });
    expect(JSON.stringify(sent[0])).toContain("Claude ha dejado 3 ofertas nuevas");
  });

  it("CA-10: guarda todos los campos de la oferta (ubicación, salario, descripción, contacto y fecha)", async () => {
    const user = await newUser();
    const saved = await saveOne(user, {
      ubicacion: "Remoto (España)",
      salario: "30-35 k€",
      descripcion: "Funciones: APIs.\n\nRequisitos: Node.js.",
      contacto: "Laura Gómez, laura@acme.com",
      publicada: todayISO(),
    });
    expect(await row(user, saved.id)).toMatchObject({
      location: "Remoto (España)",
      salary: "30-35 k€",
      description: "Funciones: APIs.\n\nRequisitos: Node.js.",
      contact: "Laura Gómez, laura@acme.com",
      posted_on: todayISO(),
    });
  });
});

describe("guardar_ofertas: sin repetir (CA-11)", () => {
  it("CA-11: la repetida (misma URL con ?utm_source=x) vuelve en omitidas sin cambiar la fila, y la nueva se guarda", async () => {
    const user = await newUser();
    const url = `https://jobs.example.com/${uid()}`;
    const original = await saveOne(user, { titulo: "Original", url });
    const before = (await row(user, original.id))!;
    const noticesBefore = (await notices(user)).length;

    const fresh = offerInput({ titulo: "Nueva de verdad" });
    const out = await saveOffers(user, [{ ...offerInput(), titulo: "Otro título, misma URL", url: `${url}?utm_source=x&trk=y` }, fresh]);
    expect(out.omitidas).toEqual([{ titulo: "Otro título, misma URL", empresa: "Acme" }]);
    expect(out.guardadas).toHaveLength(1);
    expect(out.guardadas[0].titulo).toBe("Nueva de verdad");

    expect(await row(user, original.id)).toEqual(before);
    expect(await rowCount(user)).toBe(2);
    expect((await notices(user)).length, "guardó una: avisa").toBe(noticesBefore + 1);
  });

  it("CA-11: con todas repetidas no guarda nada ni crea aviso", async () => {
    const user = await newUser();
    const url = `https://jobs.example.com/${uid()}`;
    const first = await saveOne(user, { url });
    const second = await saveOne(user, { url: undefined, titulo: "Sin URL", fuente: "correo" });
    const noticesBefore = (await notices(user)).length;

    const out = await saveOffers(user, [offerInput({ url: `${url}#aplicar` }), offerInput({ url: undefined, titulo: "  sin   url ", fuente: "correo" })]);
    expect(out.guardadas).toEqual([]);
    expect(out.omitidas).toHaveLength(2);
    expect(await rowCount(user)).toBe(2);
    expect(await row(user, first.id)).not.toBeNull();
    expect(await row(user, second.id)).not.toBeNull();
    expect((await notices(user)).length).toBe(noticesBefore);
  });

  it("CA-11: dos iguales en la misma llamada guardan una y omiten la otra", async () => {
    const user = await newUser();
    const same = offerInput();
    const out = await saveOffers(user, [same, { ...same }]);
    expect(out.guardadas).toHaveLength(1);
    expect(out.omitidas).toHaveLength(1);
    expect(await rowCount(user)).toBe(1);
  });

  it("CA-11: la misma oferta de otro usuario no cuenta como repetida", async () => {
    const [a, b] = [await newUser(), await newUser()];
    const same = offerInput();
    await saveOffers(a, [same]);
    const out = await saveOffers(b, [same]);
    expect(out.guardadas).toHaveLength(1);
    expect(out.omitidas).toEqual([]);
  });
});

describe("guardar_ofertas: todo o nada (CA-12)", () => {
  it("CA-12: una URL «javascript:» en la segunda oferta da {error} con su posición y no guarda ninguna", async () => {
    const user = await newUser();
    const message = await failure(user, "guardar_ofertas", { ofertas: [offerInput(), offerInput({ url: "javascript:alert(1)" })] });
    // La posición: la segunda (2 si cuenta desde 1; 1 si es el índice de la lista).
    expect(message).toMatch(/\b[12]\b/);
    expect(await rowCount(user)).toBe(0);
    expect(await notices(user)).toEqual([]);
  });

  it("CA-12: 31 ofertas dan {error} y no se guarda ninguna", async () => {
    const user = await newUser();
    await failure(user, "guardar_ofertas", { ofertas: Array.from({ length: 31 }, (_, i) => offerInput({ titulo: `Oferta ${i}` })) });
    expect(await rowCount(user)).toBe(0);
  });

  it("CA-12: con 30 se guardan las 30", async () => {
    const user = await newUser();
    const out = await saveOffers(user, Array.from({ length: 30 }, (_, i) => offerInput({ titulo: `Oferta ${i}` })));
    expect(out.guardadas).toHaveLength(30);
    expect(await rowCount(user)).toBe(30);
  });

  it("CA-12: un título vacío o una fuente desconocida también dan {error} sin guardar nada", async () => {
    const user = await newUser();
    await failure(user, "guardar_ofertas", { ofertas: [offerInput(), offerInput({ titulo: "" })] });
    await failure(user, "guardar_ofertas", { ofertas: [offerInput(), offerInput({ fuente: "twitter" })] });
    expect(await rowCount(user)).toBe(0);
  });
});

describe("guardar_ofertas: tope de 500 (CA-13)", () => {
  it("CA-13: con 500 ofertas, una nueva da {error} que pide borrar o descartar y no se guarda", async () => {
    const user = await newUser();
    await fill(user, 500);
    expect(await rowCount(user)).toBe(500);

    const message = await failure(user, "guardar_ofertas", { ofertas: [offerInput()] });
    expect(message).toMatch(/borr|descart/i);
    expect(await rowCount(user)).toBe(500);
  });

  it("CA-13: con 499 se guarda una más, y con 500 la siguiente ya no", async () => {
    const user = await newUser();
    await fill(user, 499);
    const out = await saveOffers(user, [offerInput()]);
    expect(out.guardadas).toHaveLength(1);
    expect(await rowCount(user)).toBe(500);
    await failure(user, "guardar_ofertas", { ofertas: [offerInput()] });
    expect(await rowCount(user)).toBe(500);
  });
});

// ─── CA-14 y CA-15: guardar_valoracion_oferta ───────────────────

describe("guardar_valoracion_oferta (CA-14, CA-15)", () => {
  it("CA-14: guarda la valoración con la fecha del CV de ese momento; otra la sustituye sin acumular y ninguna avisa", async () => {
    const user = await newUser();
    await withResume(user);
    const saved = await saveOne(user);
    const noticesBefore = (await notices(user)).length;

    const first = await call(user, "guardar_valoracion_oferta", rating(saved.id));
    expect(first.error).toBeUndefined();
    const rated = (await row(user, saved.id))!;
    expect(rated).toMatchObject({
      match_score: 82,
      match_verdict: "adaptar",
      match_summary: "Encaja bien en backend; le falta experiencia con Docker.",
      match_advice: "Matiza el proyecto de la tienda online.",
    });
    expect(rated.match_fits).toEqual(["Node.js y TypeScript", "Proyectos con pagos"]);
    expect(rated.match_mismatch).toEqual(["Presencial en Barcelona"]);
    expect(JSON.stringify(rated.match_gaps)).toContain("Docker en producción");
    expect(JSON.stringify(rated.match_gaps)).toContain("bloquea");
    expect(rated.rated_at).not.toBeNull();
    expect(Date.parse(rated.rated_resume_at!)).toBe(Date.parse((await resumeUploadedAt(user))!));
    expect(await notices(user), "valorar no avisa al móvil").toHaveLength(noticesBefore);

    // Otra valoración sustituye a la anterior: no se suman las listas ni se conserva el consejo.
    const second = await call(user, "guardar_valoracion_oferta", {
      id: saved.id,
      encaje: 40,
      veredicto: "descartar",
      resumen: "No encaja.",
      cuadra: ["SQL"],
      falta: [{ texto: "Kubernetes", gravedad: "pesa" }],
      no_cuadra: ["Sueldo bajo"],
    });
    expect(second.error).toBeUndefined();
    const replaced = (await row(user, saved.id))!;
    expect(replaced).toMatchObject({ match_score: 40, match_verdict: "descartar", match_summary: "No encaja.", match_advice: null });
    expect(replaced.match_fits).toEqual(["SQL"]);
    expect(replaced.match_mismatch).toEqual(["Sueldo bajo"]);
    expect(JSON.stringify(replaced.match_gaps)).toContain("Kubernetes");
    expect(JSON.stringify(replaced.match_gaps)).not.toContain("Docker");
    expect(await notices(user)).toHaveLength(noticesBefore);
  });

  it("CA-14: un id inexistente o de otro usuario devuelve «Oferta no encontrada»", async () => {
    const [a, b] = [await newUser(), await newUser()];
    await withResume(a);
    await withResume(b);
    const mine = await saveOne(a);

    expect(await call(a, "guardar_valoracion_oferta", rating(randomUUID()))).toEqual(NOT_FOUND);
    expect(await call(b, "guardar_valoracion_oferta", rating(mine.id))).toEqual(NOT_FOUND);
    expect((await row(a, mine.id))!.match_score).toBeNull();
  });

  it("CA-15: sin CV da {error} NO_RESUME y la oferta sigue sin valoración", async () => {
    const user = await newUser();
    const saved = await saveOne(user);

    expect(await call(user, "guardar_valoracion_oferta", rating(saved.id))).toEqual({ error: NO_RESUME });
    expect(await row(user, saved.id)).toMatchObject({ match_score: null, match_verdict: null, rated_at: null, rated_resume_at: null });
  });
});

// ─── CA-16: guardar_cv_adaptado ─────────────────────────────────

describe("guardar_cv_adaptado (CA-16)", () => {
  it("CA-16: crea el PDF en <userId>/ofertas/, guarda la ruta, la carta y la fecha, y avisa al móvil", async () => {
    const user = await newUser();
    const saved = await saveOne(user, { titulo: "Backend Node" });
    const noticesBefore = (await notices(user)).length;

    const out = await call(user, "guardar_cv_adaptado", { id: saved.id, cv: cvInput(), carta: "Hola, me interesa el puesto." });
    expect(out.error, JSON.stringify(out)).toBeUndefined();

    const adapted = (await row(user, saved.id))!;
    expect(adapted.cv_path).toMatch(new RegExp(`^${user.id}/ofertas/[0-9a-f-]{36}\\.pdf$`));
    expect(adapted.cv_letter).toBe("Hola, me interesa el puesto.");
    expect(adapted.cv_at).not.toBeNull();
    const { error, bytes } = await download(user, adapted.cv_path!);
    expect(error).toBeNull();
    expect(bytes!.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(await files(user)).toEqual([adapted.cv_path!.split("/").pop()]);

    const sent = (await notices(user)).slice(noticesBefore);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: "claude", url: `/empleo/oferta/${saved.id}` });
    expect(JSON.stringify(sent[0])).toContain("Backend Node");
  });

  it("CA-16: otro CV cambia el archivo, borra el viejo y conserva la carta si no llega otra", async () => {
    const user = await newUser();
    const saved = await saveOne(user);
    await call(user, "guardar_cv_adaptado", { id: saved.id, cv: cvInput(), carta: "Carta original" });
    const first = (await row(user, saved.id))!;

    const out = await call(user, "guardar_cv_adaptado", { id: saved.id, cv: cvInput({ nombre: "Ana Pérez García", resumen: "Otro resumen" }) });
    expect(out.error, JSON.stringify(out)).toBeUndefined();
    const second = (await row(user, saved.id))!;
    expect(second.cv_path).not.toBe(first.cv_path);
    expect(second.cv_path).toMatch(new RegExp(`^${user.id}/ofertas/[0-9a-f-]{36}\\.pdf$`));
    expect(second.cv_letter).toBe("Carta original");
    expect((await download(user, first.cv_path!)).error, "el PDF viejo ya no existe").not.toBeNull();
    expect((await download(user, second.cv_path!)).error).toBeNull();
    expect(await files(user)).toEqual([second.cv_path!.split("/").pop()]);

    // Con carta nueva, la sustituye.
    await call(user, "guardar_cv_adaptado", { id: saved.id, cv: cvInput(), carta: "Carta nueva" });
    expect((await row(user, saved.id))!.cv_letter).toBe("Carta nueva");
    expect(await files(user)).toHaveLength(1);
  });

  it("CA-16: un CV inválido da {error} y deja la oferta, el PDF y la carta como estaban, sin archivos sueltos", async () => {
    const user = await newUser();
    const saved = await saveOne(user);
    await call(user, "guardar_cv_adaptado", { id: saved.id, cv: cvInput(), carta: "Carta original" });
    const before = (await row(user, saved.id))!;
    const filesBefore = await files(user);

    await failure(user, "guardar_cv_adaptado", { id: saved.id, cv: { nombre: "Ana", contacto: [] } }); // sin experiencia, proyectos ni formación
    await failure(user, "guardar_cv_adaptado", { id: saved.id, cv: cvInput({ nombre: "" }) });
    await failure(user, "guardar_cv_adaptado", { id: saved.id, cv: cvInput(), carta: "a".repeat(3001) });

    expect(await row(user, saved.id)).toEqual(before);
    expect(await files(user)).toEqual(filesBefore);
  });

  it("CA-16: una oferta que no es tuya o no existe da «Oferta no encontrada» y no deja archivos", async () => {
    const [a, b] = [await newUser(), await newUser()];
    const mine = await saveOne(a);

    expect(await call(b, "guardar_cv_adaptado", { id: mine.id, cv: cvInput() })).toEqual(NOT_FOUND);
    expect(await call(b, "guardar_cv_adaptado", { id: randomUUID(), cv: cvInput() })).toEqual(NOT_FOUND);
    expect(await files(b)).toEqual([]);
    expect(await files(a)).toEqual([]);
    expect((await row(a, mine.id))!.cv_path).toBeNull();
  });
});

// ─── CA-17: guardar_guion_llamada ───────────────────────────────

describe("guardar_guion_llamada (CA-17)", () => {
  it("CA-17: el segundo guion sustituye al primero y cada uno avisa al móvil", async () => {
    const user = await newUser();
    const saved = await saveOne(user, { fuente: "telefono", url: undefined });
    const noticesBefore = (await notices(user)).length;

    const first = await call(user, "guardar_guion_llamada", { id: saved.id, guion: "## Apertura\n\nHola, soy Ana." });
    expect(first.error).toBeUndefined();
    expect((await row(user, saved.id))!.call_script).toBe("## Apertura\n\nHola, soy Ana.");
    expect((await notices(user)).length).toBe(noticesBefore + 1);

    const second = await call(user, "guardar_guion_llamada", { id: saved.id, guion: "## Apertura\n\nBuenos días, llamo por el puesto." });
    expect(second.error).toBeUndefined();
    const after = (await row(user, saved.id))!;
    expect(after.call_script).toBe("## Apertura\n\nBuenos días, llamo por el puesto.");
    expect(after.call_script_at).not.toBeNull();
    expect((await notices(user)).length).toBe(noticesBefore + 2);
  });

  it("CA-17: un guion de 12 001 letras da {error} y el anterior se queda; uno de 12 000 se guarda", async () => {
    const user = await newUser();
    const saved = await saveOne(user);
    await call(user, "guardar_guion_llamada", { id: saved.id, guion: "Guion corto" });

    await failure(user, "guardar_guion_llamada", { id: saved.id, guion: "a".repeat(12_001) });
    expect((await row(user, saved.id))!.call_script).toBe("Guion corto");

    expect((await call(user, "guardar_guion_llamada", { id: saved.id, guion: "a".repeat(12_000) })).error).toBeUndefined();
    expect((await row(user, saved.id))!.call_script).toHaveLength(12_000);
  });

  it("CA-17: sin guion (vacío) da {error}", async () => {
    const user = await newUser();
    const saved = await saveOne(user);
    await failure(user, "guardar_guion_llamada", { id: saved.id, guion: "   " });
    expect((await row(user, saved.id))!.call_script).toBeNull();
  });
});

// ─── CA-18: ver_ofertas ─────────────────────────────────────────

describe("ver_ofertas (CA-18)", () => {
  it("CA-18: sin id, la lista trae los campos del contrato y las marcas de valorada, CV adaptado y guion", async () => {
    const user = await newUser();
    await withResume(user);
    const [rated, adapted, scripted] = (
      await saveOffers(user, [
        offerInput({ titulo: "Valorada", descripcion: "Requisitos: Node.js" }),
        offerInput({ titulo: "Con CV adaptado" }),
        offerInput({ titulo: "Con guion", fuente: "telefono", url: undefined }),
      ])
    ).guardadas;
    await call(user, "guardar_valoracion_oferta", rating(rated.id));
    await call(user, "guardar_cv_adaptado", { id: adapted.id, cv: cvInput(), carta: "Carta" });
    await call(user, "guardar_guion_llamada", { id: scripted.id, guion: "Guion" });

    const out = await call(user, "ver_ofertas");
    expect(out.hoy).toBe(todayISO());
    expect(out.cv_subido).toBe(true);
    const list = out.ofertas as Array<Record<string, unknown>>;
    expect(list).toHaveLength(3);
    for (const item of list) {
      expect(Object.keys(item).sort()).toEqual(["empresa", "encaje", "estado", "fuente", "id", "tiene_cv_adaptado", "tiene_guion", "titulo", "url", "valoracion_desactualizada"]);
    }
    const byId = (id: string) => list.find((o) => o.id === id)!;
    expect(byId(rated.id)).toMatchObject({ titulo: "Valorada", empresa: "Acme", fuente: "linkedin", estado: "nueva", encaje: 82, valoracion_desactualizada: false, tiene_cv_adaptado: false, tiene_guion: false });
    expect(byId(adapted.id)).toMatchObject({ encaje: null, valoracion_desactualizada: false, tiene_cv_adaptado: true, tiene_guion: false });
    expect(byId(scripted.id)).toMatchObject({ fuente: "telefono", url: null, encaje: null, tiene_cv_adaptado: false, tiene_guion: true });
    // La lista no lleva el texto de la oferta: eso es solo con id.
    expect(JSON.stringify(list)).not.toContain("Requisitos: Node.js");
  });

  it("CA-18: con id trae la descripción, el contacto, la valoración completa, el guion y la carta", async () => {
    const user = await newUser();
    await withResume(user);
    const saved = await saveOne(user, { descripcion: "Requisitos: Node.js y SQL", contacto: "Laura Gómez, laura@acme.com", ubicacion: "Madrid · híbrido", salario: "30 k€" });
    await call(user, "guardar_valoracion_oferta", rating(saved.id));
    await call(user, "guardar_cv_adaptado", { id: saved.id, cv: cvInput(), carta: "Carta de presentación corta" });
    await call(user, "guardar_guion_llamada", { id: saved.id, guion: "## Apertura\n\nHola, soy Ana." });

    const full = await call(user, "ver_ofertas", { id: saved.id });
    expect(full.error).toBeUndefined();
    const text = JSON.stringify(full);
    for (const part of [
      "Requisitos: Node.js y SQL",
      "Laura Gómez, laura@acme.com",
      "Madrid · híbrido",
      "Encaja bien en backend",
      "Node.js y TypeScript",
      "Docker en producción",
      "bloquea",
      "Presencial en Barcelona",
      "Matiza el proyecto de la tienda online.",
      "Hola, soy Ana.",
      "Carta de presentación corta",
    ]) {
      expect(text, part).toContain(part);
    }
  });

  it("CA-18: un id inexistente da «Oferta no encontrada»", async () => {
    const user = await newUser();
    expect(await call(user, "ver_ofertas", { id: randomUUID() })).toEqual(NOT_FOUND);
  });

  it("CA-18: sin ofertas devuelve ofertas: [] (y dice si hay CV)", async () => {
    const user = await newUser();
    expect(await call(user, "ver_ofertas")).toEqual({ hoy: todayISO(), cv_subido: false, ofertas: [] });
    await withResume(user);
    expect(await call(user, "ver_ofertas")).toEqual({ hoy: todayISO(), cv_subido: true, ofertas: [] });
  });

  it("CA-18: trae las 200 más recientes", async () => {
    const user = await newUser();
    const base = Date.UTC(2026, 0, 1);
    await fill(user, 205, (i) => ({ created_at: new Date(base + i * 60_000).toISOString() }));

    const list = ((await call(user, "ver_ofertas")).ofertas as Array<{ titulo: string }>).map((o) => o.titulo);
    expect(list).toHaveLength(200);
    expect(list).toContain("Relleno 204");
    expect(list).not.toContain("Relleno 0");
    expect(list).not.toContain("Relleno 4");
    expect(list).toContain("Relleno 5");
  });

  it("CA-18: una valoración de un CV anterior sale como valoracion_desactualizada", async () => {
    const user = await newUser();
    await withResume(user);
    const saved = await saveOne(user);
    await call(user, "guardar_valoracion_oferta", rating(saved.id));
    expect(((await call(user, "ver_ofertas")).ofertas as Array<Record<string, unknown>>)[0].valoracion_desactualizada).toBe(false);

    await withResume(user); // un CV nuevo, posterior a la valoración
    expect(((await call(user, "ver_ofertas")).ofertas as Array<Record<string, unknown>>)[0].valoracion_desactualizada).toBe(true);
  });
});

// ─── CA-19: cuentas separadas ───────────────────────────────────

describe("cuentas separadas (CA-19)", () => {
  it("CA-19: B no ve, valora, adapta, guioniza, cambia ni borra la oferta de A, y el PDF de A sigue donde estaba", async () => {
    const [a, b] = [await newUser(), await newUser()];
    await withResume(a);
    await withResume(b); // para que «sin CV» no oculte el motivo real
    const mine = await saveOne(a, { titulo: "Solo de A" });
    await call(a, "guardar_cv_adaptado", { id: mine.id, cv: cvInput(), carta: "Carta de A" });
    await call(a, "guardar_guion_llamada", { id: mine.id, guion: "Guion de A" });
    const before = (await row(a, mine.id))!;
    const counts = { rowsB: await rowCount(b), filesB: await files(b), noticesA: (await notices(a)).length, noticesB: (await notices(b)).length };

    expect(await call(b, "ver_ofertas", { id: mine.id })).toEqual(NOT_FOUND);
    expect(await call(b, "guardar_valoracion_oferta", rating(mine.id))).toEqual(NOT_FOUND);
    expect(await call(b, "guardar_cv_adaptado", { id: mine.id, cv: cvInput({ nombre: "Intruso" }) })).toEqual(NOT_FOUND);
    expect(await call(b, "guardar_guion_llamada", { id: mine.id, guion: "Guion de B" })).toEqual(NOT_FOUND);
    // Las acciones de la app no hacen nada con una id ajena (RLS): da igual si devuelven error o nada.
    await runAsUser(b.email, () => setOfferStatus(mine.id, "descartada")).catch(() => undefined);
    await runAsUser(b.email, () => deleteOffer(mine.id)).catch(() => undefined);

    const seenByB = await call(b, "ver_ofertas");
    expect((seenByB.ofertas as Array<{ id: string }>).map((o) => o.id)).not.toContain(mine.id);
    expect(JSON.stringify(seenByB)).not.toContain("Solo de A");

    // La oferta de A y su PDF siguen igual.
    expect(await row(a, mine.id)).toEqual(before);
    expect((await download(a, before.cv_path!)).error).toBeNull();
    expect({ rowsB: await rowCount(b), filesB: await files(b), noticesA: (await notices(a)).length, noticesB: (await notices(b)).length }).toEqual(counts);

    // B no puede ni bajar ni firmar el PDF de A.
    expect((await b.db.storage.from(FILES_BUCKET).download(before.cv_path!)).error).not.toBeNull();
    const signed = await b.db.storage.from(FILES_BUCKET).createSignedUrl(before.cv_path!, 60);
    expect(signed.error !== null || signed.data === null).toBe(true);
  });

  it("CA-19: las pantallas de B tampoco enseñan lo de A", async () => {
    const [a, b] = [await newUser(), await newUser()];
    const title = `Solo de A ${uid()}`;
    await saveOne(a, { titulo: title });
    expect(JSON.stringify(await runAsUser(b.email, () => getOffersScreen()))).not.toContain(title);
  });
});

// ─── CA-20: lo que hace el usuario en la app ────────────────────

/** El formulario de «Añadir una oferta» (los campos de la hoja). */
function offerForm(fields: Record<string, string> = {}) {
  const fd = new FormData();
  const values: Record<string, string> = { title: "Frontend en Beta", company: "Beta", source: "indeed", url: "", description: "", ...fields };
  for (const [name, value] of Object.entries(values)) fd.set(name, value);
  return fd;
}

describe("estado, borrado y alta a mano (CA-20)", () => {
  it("CA-20: setOfferStatus cambia el estado (aplicada, descartada, nueva) y persiste", async () => {
    const user = await newUser();
    const saved = await saveOne(user);

    for (const status of ["aplicada", "descartada", "nueva"]) {
      expect(await runAsUser(user.email, () => setOfferStatus(saved.id, status)), status).toBeUndefined();
      expect((await row(user, saved.id))!.status).toBe(status);
    }
  });

  it("CA-20: deleteOffer quita la fila y el PDF del CV adaptado de Storage", async () => {
    const user = await newUser();
    const saved = await saveOne(user);
    await call(user, "guardar_cv_adaptado", { id: saved.id, cv: cvInput() });
    const path = (await row(user, saved.id))!.cv_path!;
    expect((await download(user, path)).error).toBeNull();

    expect(await runAsUser(user.email, () => deleteOffer(saved.id))).toBeUndefined();
    expect(await row(user, saved.id)).toBeNull();
    expect((await download(user, path)).error).not.toBeNull();
    expect(await files(user)).toEqual([]);
  });

  it("CA-20: deleteOffer de una oferta sin CV adaptado también la borra", async () => {
    const user = await newUser();
    const saved = await saveOne(user);
    expect(await runAsUser(user.email, () => deleteOffer(saved.id))).toBeUndefined();
    expect(await row(user, saved.id)).toBeNull();
  });

  it("CA-20: addOffer crea la oferta como «nueva» con su enlace y su texto", async () => {
    const user = await newUser();
    const url = `https://jobs.example.com/${uid()}`;
    const result = await runAsUser(user.email, () => addOffer(offerForm({ url, description: "Funciones y requisitos pegados" })));
    expect(result).toBeUndefined();

    const created = ((await user.db.from("job_offers").select("*")).data as Row[])[0];
    expect(created).toMatchObject({ title: "Frontend en Beta", company: "Beta", source: "indeed", status: "nueva", url, description: "Funciones y requisitos pegados", match_score: null });
    expect(created.dedupe_key.length).toBeGreaterThan(0);
  });

  it("CA-20: addOffer respeta la clave: la repetida (misma URL con rastreo, o mismo título y empresa) da «Ya tienes esta oferta»", async () => {
    const user = await newUser();
    const url = `https://jobs.example.com/${uid()}`;
    expect(await runAsUser(user.email, () => addOffer(offerForm({ url })))).toBeUndefined();
    expect(await runAsUser(user.email, () => addOffer(offerForm({ url: `${url}?utm_source=x` })))).toEqual({ error: "Ya tienes esta oferta" });

    expect(await runAsUser(user.email, () => addOffer(offerForm({ title: "Sin enlace", company: "Gamma" })))).toBeUndefined();
    expect(await runAsUser(user.email, () => addOffer(offerForm({ title: "  sin ENLACE ", company: "gamma" })))).toEqual({ error: "Ya tienes esta oferta" });
    expect(await rowCount(user)).toBe(2);
  });

  it("CA-20: una oferta que ya guardó Claude cuenta como repetida al añadirla a mano", async () => {
    const user = await newUser();
    const url = `https://jobs.example.com/${uid()}`;
    await saveOne(user, { url });
    expect(await runAsUser(user.email, () => addOffer(offerForm({ url })))).toEqual({ error: "Ya tienes esta oferta" });
    expect(await rowCount(user)).toBe(1);
  });
});

// ─── CA-21: un CV nuevo y las valoraciones ──────────────────────

describe("valoración y CV nuevo (CA-21)", () => {
  it("CA-21: al subir un CV nuevo la oferta conserva su valoración y pasa a ser «de un CV anterior»", async () => {
    const user = await newUser();
    await withResume(user);
    const saved = await saveOne(user);
    await call(user, "guardar_valoracion_oferta", rating(saved.id));
    const rated = (await row(user, saved.id))!;
    expect(isMatchStale(rated.rated_resume_at, await resumeUploadedAt(user))).toBe(false);

    await withResume(user);
    const after = (await row(user, saved.id))!;
    expect(after).toMatchObject({ match_score: 82, match_verdict: "adaptar", match_summary: rated.match_summary });
    expect(after.match_fits).toEqual(rated.match_fits);
    expect(isMatchStale(after.rated_resume_at, await resumeUploadedAt(user))).toBe(true);
  });

  it("CA-21: borrar el CV también la deja como «de un CV anterior», con su valoración intacta", async () => {
    const user = await newUser();
    await withResume(user);
    const saved = await saveOne(user);
    await call(user, "guardar_valoracion_oferta", rating(saved.id));

    expect(await runAsUser(user.email, () => deleteResume())).toBeUndefined();
    const after = (await row(user, saved.id))!;
    expect(after.match_score).toBe(82);
    expect(await resumeUploadedAt(user)).toBeNull();
    expect(isMatchStale(after.rated_resume_at, await resumeUploadedAt(user))).toBe(true);
  });
});

// ─── Lo que pinta la app (lecturas de la pantalla) ──────────────

describe("lecturas de la pantalla (plan T3, CA-24 a CA-26)", () => {
  it("getOffersScreen filtra por estado y por fuente y no trae el texto de la oferta ni el guion", async () => {
    const user = await newUser();
    const [nueva, aplicada, descartada] = (
      await saveOffers(user, [
        offerInput({ titulo: `Nueva ${uid()}`, fuente: "linkedin", descripcion: "TEXTO-PRIVADO-DE-LA-OFERTA" }),
        offerInput({ titulo: `Aplicada ${uid()}`, fuente: "infojobs" }),
        offerInput({ titulo: `Descartada ${uid()}`, fuente: "infojobs" }),
      ])
    ).guardadas;
    await call(user, "guardar_guion_llamada", { id: nueva.id, guion: "GUION-PRIVADO" });
    await runAsUser(user.email, () => setOfferStatus(aplicada.id, "aplicada"));
    await runAsUser(user.email, () => setOfferStatus(descartada.id, "descartada"));

    const screen = (estado?: string, fuente?: string) => runAsUser(user.email, () => getOffersScreen(estado, fuente)).then((r) => JSON.stringify(r));
    const all = await screen();
    for (const offer of [nueva, aplicada, descartada]) expect(all, offer.titulo).toContain(offer.titulo);
    expect(all).not.toContain("TEXTO-PRIVADO-DE-LA-OFERTA");
    expect(all).not.toContain("GUION-PRIVADO");

    const onlyDiscarded = await screen("descartada");
    expect(onlyDiscarded).toContain(descartada.titulo);
    expect(onlyDiscarded).not.toContain(nueva.titulo);
    expect(onlyDiscarded).not.toContain(aplicada.titulo);

    const onlyInfojobs = await screen(undefined, "infojobs");
    expect(onlyInfojobs).toContain(aplicada.titulo);
    expect(onlyInfojobs).toContain(descartada.titulo);
    expect(onlyInfojobs).not.toContain(nueva.titulo);

    const both = await screen("descartada", "infojobs");
    expect(both).toContain(descartada.titulo);
    expect(both).not.toContain(aplicada.titulo);
  });

  it("getOffer enseña el texto, el guion y la carta, y firma el PDF del CV adaptado para abrirlo", async () => {
    const user = await newUser();
    const saved = await saveOne(user, { descripcion: "Funciones: APIs", contacto: "Laura Gómez" });
    await call(user, "guardar_cv_adaptado", { id: saved.id, cv: cvInput(), carta: "Carta para la pantalla" });
    await call(user, "guardar_guion_llamada", { id: saved.id, guion: "Guion para la pantalla" });

    const text = JSON.stringify(await runAsUser(user.email, () => getOffer(saved.id)));
    for (const part of ["Funciones: APIs", "Laura Gómez", "Carta para la pantalla", "Guion para la pantalla"]) expect(text, part).toContain(part);

    const url = text.match(/https?:\/\/[^"\\]+\/ofertas\/[^"\\]+\.pdf[^"\\]*/)?.[0];
    expect(url, "una URL firmada del PDF").toBeDefined();
    const response = await fetch(url!);
    expect(response.ok).toBe(true);
    expect(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });
});
