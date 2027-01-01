// Publicaciones de LinkedIn escritas por Claude (spec 015): guardar y editar por MCP (imagen incluida), avisos de
// día repetido, cuentas separadas, lectura para Claude, publicar y borrar desde la app, y el calendario global.
// El recordatorio de la mañana (CA-13) está en cron.test.ts, con el web-push simulado.
import { randomUUID } from "node:crypto";
import { loadImage } from "@napi-rs/canvas";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getCalendarItems } from "@/features/calendario/queries";
import { freeDesigns, type Design, type DesignPost } from "@/features/contenido/linkedin-design";
import { deleteLinkedinPost, setPostPublished } from "@/features/contenido/linkedin-actions";
import { getLinkedinPosts, listPostsForClaude } from "@/features/contenido/linkedin";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { addDays, todayISO } from "@/lib/dates";
import { FILES_BUCKET } from "@/lib/env";
import { runAsUser } from "@/lib/supabase/owner";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
const extra: TestUser[] = [];
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("linkedin-a"), createTestUser("linkedin-b")]);
  await Promise.all([quietOff(a), quietOff(b)]);
});
afterAll(async () => {
  await Promise.all([a, b, ...extra].map((u) => deleteTestUser(u)));
});

type Out = Record<string, unknown>;
type Row = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  image_path: string | null;
  image_alt: string | null;
  publish_date: string;
  publish_time: string;
  reason: string | null;
  published_at: string | null;
};

function call(user: TestUser, name: string, args: Record<string, unknown>) {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la herramienta ${name}`);
  return runAsUser(user.email, () => tool.run(tool.input.parse(args))) as Promise<Out>;
}

/** Lo que devuelve guardar_post_linkedin cuando falla: su `error`, o el mensaje de la validación si se rechaza antes. */
const failure = async (user: TestUser, args: Record<string, unknown>) => {
  const settled = await call(user, "guardar_post_linkedin", args).then(
    (out) => out,
    (error: unknown) => ({ error: error instanceof Error ? error.message : String(error) }),
  );
  expect(settled, "debía fallar").toHaveProperty("error");
  return String(settled.error);
};

const save = (user: TestUser, args: Record<string, unknown>) => call(user, "guardar_post_linkedin", args);

/** Una imagen cualquiera, para lo que tiene que fallar antes de guardarse. */
const ANY_IMAGE = { tipo: "cambio", archivo: "app.ts", antes: "any", despues: "unknown" };
const IMAGES: Record<Design, object> = {
  cambio: ANY_IMAGE,
  esquema: { tipo: "esquema", titular: "Un esquema", archivo: "a.md", bloques: Array(3).fill({ titulo: "# Uno", lineas: ["Línea"], etiqueta: "Qué es" }) },
  chats: { tipo: "chats", izquierda: { titulo: "Antes", mensajes: Array(3).fill({ de: "yo", texto: "Hola" }) }, derecha: { titulo: "Ahora", mensajes: Array(2).fill({ de: "ia", texto: "Hecho" }) } },
  editor: { tipo: "editor", titular: "Un archivo", archivos: ["a.ts", "b.ts", "c.ts"], abierto: "b.ts", lineas: ["# Uno", "a", "b", "", "c", "d"] },
  mapa: { tipo: "mapa", titular: "Un mapa", centro: { texto: "API" }, destinos: [{ texto: "Uno" }, { texto: "Dos" }] },
};
/** La imagen de un post con un diseño que su sitio admite: los diseños se alternan (spec 028). */
async function picture(user: TestUser, alt: string, hora = "09:00", id: string | null = null) {
  const { data } = await user.db.from("linkedin_posts").select("id, publish_date, publish_time, image_path").order("publish_date", { ascending: false });
  const [design] = freeDesigns(data as DesignPost[], { id, day: FUTURE, time: hora });
  return { imagen: IMAGES[design], imagen_descripcion: alt };
}

const FUTURE = addDays(todayISO(), 5);
const title = (prefix = "Post") => `${prefix} ${randomUUID().slice(0, 8)}`;
const BODY = "Primer párrafo con gancho.\n\nSegundo párrafo, más corto.\n\n¿Y tú qué opinas? #programación";
const SAVED = "Post guardado en root (pestaña LinkedIn de Contenido).";
const PAST = "El día ya pasó: elige hoy o uno posterior";

const row = async (user: TestUser, id: string) =>
  (await user.db.from("linkedin_posts").select("*").eq("id", id).maybeSingle()).data as Row | null;
const rowCount = async (user: TestUser) => (await user.db.from("linkedin_posts").select("id", { count: "exact", head: true })).count;
const files = async (user: TestUser) =>
  ((await user.db.storage.from(FILES_BUCKET).list(`${user.id}/linkedin`)).data ?? []).map((f) => f.name).sort();
const download = async (user: TestUser, path: string) => {
  const { data, error } = await user.db.storage.from(FILES_BUCKET).download(path);
  return { error, png: data ? Buffer.from(await data.arrayBuffer()) : null };
};
const noticeCount = async (user: TestUser) => (await user.db.from("notifications").select("id", { count: "exact", head: true })).count;

/** Inserta un post directamente (sin pasar por la herramienta): sirve para días pasados y publicados. */
async function seedPost(user: TestUser, fields: Partial<Row> = {}) {
  const { data, error } = await user.db
    .from("linkedin_posts")
    .insert({ title: title(), body: BODY, publish_date: FUTURE, publish_time: "14:30", ...fields })
    .select("*")
    .single();
  if (error) throw error;
  return data as Row;
}

describe("guardar_post_linkedin: crear (CA-5)", () => {
  it("CA-5: crea el post pendiente con el texto normalizado, la imagen en Storage y sin ningún aviso", async () => {
    const t = title();
    const noticesBefore = await noticeCount(a);
    const result = await save(a, {
      titulo: t,
      texto: "Primer párrafo con gancho.  \r\n\r\n\r\n\r\nSegundo párrafo, más corto.\t\n\n¿Y tú qué opinas? #programación  ",
      dia: FUTURE,
      hora: "14:30",
      motivo: "Martes a primera hora: es cuando más gente de tu sector abre LinkedIn.",
      ...(await picture(a, "Una cifra grande sobre fondo azul", "14:30")),
    });

    expect(result).toEqual({ id: expect.any(String), mensaje: SAVED });
    expect(result).not.toHaveProperty("aviso");
    const saved = await row(a, result.id as string);
    expect(saved).toMatchObject({
      user_id: a.id,
      title: t,
      body: BODY,
      image_alt: "Una cifra grande sobre fondo azul",
      publish_date: FUTURE,
      reason: "Martes a primera hora: es cuando más gente de tu sector abre LinkedIn.",
      published_at: null,
    });
    expect(saved!.publish_time).toMatch(/^14:30/);
    expect(saved!.image_path).toMatch(new RegExp(`^${a.id}/linkedin/[a-z]+-[0-2]-[0-9a-f-]{36}\\.jpg$`));

    const { error, png } = await download(a, saved!.image_path!);
    expect(error).toBeNull();
    expect(png!.subarray(0, 2).toString("hex")).toBe("ffd8"); // JPEG
    const image = await loadImage(png!);
    expect([image.width, image.height]).toEqual([1080, 1350]);
    expect(await files(a)).toContain(saved!.image_path!.split("/").pop());

    // En silencio: ni aviso en la campana ni nada que mandar al móvil.
    expect(await noticeCount(a)).toBe(noticesBefore);
  });

  it("CA-5: sin imagen guarda el post sin image_path ni image_alt", async () => {
    const filesBefore = await files(a);
    const result = await save(a, { titulo: title(), texto: BODY, dia: FUTURE, hora: "09:00" });
    expect(result).toEqual({ id: expect.any(String), mensaje: SAVED });
    expect(await row(a, result.id as string)).toMatchObject({ image_path: null, image_alt: null, reason: null, published_at: null });
    expect(await files(a)).toEqual(filesBefore);
  });

  it("CA-5: guarda un post de hoy (hoy vale)", async () => {
    const result = await save(a, { titulo: title(), texto: BODY, dia: todayISO(), hora: "23:59" });
    expect(result).not.toHaveProperty("error");
    expect((await row(a, result.id as string))!.publish_date).toBe(todayISO());
  });
});

describe("guardar_post_linkedin: errores (CA-6)", () => {
  const ok = () => ({ titulo: title(), texto: BODY, dia: FUTURE, hora: "09:00" });

  it("CA-6: un día pasado devuelve {error} y no deja fila ni archivo, ni con imagen", async () => {
    const before = { rows: await rowCount(a), files: await files(a) };
    const yesterday = addDays(todayISO(), -1);
    expect(await save(a, { ...ok(), dia: yesterday })).toEqual({ error: PAST });
    expect(await save(a, { ...ok(), dia: yesterday, imagen: ANY_IMAGE, imagen_descripcion: "Algo" })).toEqual({ error: PAST });
    expect({ rows: await rowCount(a), files: await files(a) }).toEqual(before);
  });

  it("CA-6: un diseño que no existe o una imagen sin descripción falla y no deja fila ni archivo", async () => {
    const before = { rows: await rowCount(a), files: await files(a) };
    await failure(a, { ...ok(), imagen: { tipo: "lista", titular: "De la plantilla anterior" }, imagen_descripcion: "Algo" });
    expect(await failure(a, { ...ok(), imagen: ANY_IMAGE })).toContain("Describe la imagen");
    expect({ rows: await rowCount(a), files: await files(a) }).toEqual(before);
  });

  it("CA-6: los límites de longitud fallan sin guardar nada", async () => {
    const before = { rows: await rowCount(a), files: await files(a) };
    expect(await failure(a, { ...ok(), titulo: "a".repeat(121) })).toContain("El título es demasiado largo");
    expect(await failure(a, { ...ok(), texto: "a".repeat(3001) })).toContain("El post es demasiado largo");
    expect(await failure(a, { ...ok(), motivo: "a".repeat(301) })).toContain("El motivo es demasiado largo");
    expect(await failure(a, { ...ok(), imagen: ANY_IMAGE, imagen_descripcion: "a".repeat(301) })).toContain("demasiado larga");
    expect({ rows: await rowCount(a), files: await files(a) }).toEqual(before);
  });

  it("CA-6: un error al editar con id deja el post y su imagen como estaban", async () => {
    const created = await save(a, { ...ok(), ...(await picture(a, "Original")) });
    const before = await row(a, created.id as string);
    const filesBefore = await files(a);

    expect(await save(a, { ...ok(), id: created.id, titulo: "Cambiado", dia: addDays(todayISO(), -1), imagen: ANY_IMAGE, imagen_descripcion: "Nueva" })).toEqual({ error: PAST });
    expect(await row(a, created.id as string)).toEqual(before);
    expect(await files(a)).toEqual(filesBefore);
  });
});

describe("guardar_post_linkedin: editar con id (CA-7)", () => {
  it("CA-7: sin imagen cambia texto y hora y conserva la imagen; con imagen la sustituye y borra la vieja", async () => {
    const created = await save(a, {
      titulo: title("Editable"),
      texto: BODY,
      dia: FUTURE,
      hora: "09:00",
      motivo: "Motivo original",
      ...(await picture(a, "Descripción original")),
    });
    const id = created.id as string;
    const first = (await row(a, id))!;
    // Ya publicado: editar no cambia si estaba publicado.
    const publishedAt = "2026-12-01T10:00:00.000Z";
    await a.db.from("linkedin_posts").update({ published_at: publishedAt }).eq("id", id);

    // 1) Otro texto y otra hora, sin imagen.
    const rowsBefore = await rowCount(a);
    const newBody = "Texto nuevo.\n\nSegundo párrafo nuevo.";
    const edited = await save(a, { id, titulo: first.title, texto: newBody, dia: FUTURE, hora: "18:15" });
    expect(edited).toEqual({ id, mensaje: SAVED });
    const second = (await row(a, id))!;
    expect(second.body).toBe(newBody);
    expect(second.publish_time).toMatch(/^18:15/);
    expect(second.image_path).toBe(first.image_path);
    expect(second.image_alt).toBe("Descripción original");
    expect(new Date(second.published_at!).toISOString()).toBe(publishedAt);
    expect((await download(a, first.image_path!)).error).toBeNull();
    expect(await rowCount(a), "editar no crea otra fila").toBe(rowsBefore);

    // 2) Con una imagen nueva: cambia el archivo, el viejo ya no existe y el nuevo sí.
    const withNew = await save(a, {
      id,
      titulo: first.title,
      texto: newBody,
      dia: FUTURE,
      hora: "18:15",
      ...(await picture(a, "Descripción nueva", "18:15", id)),
    });
    expect(withNew).toEqual({ id, mensaje: SAVED });
    const third = (await row(a, id))!;
    expect(third.image_path).toMatch(new RegExp(`^${a.id}/linkedin/[a-z]+-[0-2]-[0-9a-f-]{36}\\.jpg$`));
    expect(third.image_path).not.toBe(first.image_path);
    expect(third.image_alt).toBe("Descripción nueva");
    expect((await download(a, first.image_path!)).error).not.toBeNull();
    expect((await download(a, third.image_path!)).error).toBeNull();
    expect(new Date(third.published_at!).toISOString()).toBe(publishedAt);
    expect(third.reason).toBe("Motivo original");
  });

  it("spec 024: con id basta mandar la imagen; el texto, el día y la hora se conservan", async () => {
    const created = await save(a, { titulo: title("Solo imagen"), texto: BODY, dia: FUTURE, hora: "09:00" });
    const id = created.id as string;
    const before = (await row(a, id))!;
    expect(await save(a, { id, ...(await picture(a, "Un mapa", "09:00", id)) })).toMatchObject({ id });
    const after = (await row(a, id))!;
    expect(after).toMatchObject({ title: before.title, body: before.body, publish_date: before.publish_date, publish_time: before.publish_time, image_alt: "Un mapa" });
    expect(after.image_path).toMatch(/\.jpg$/);
  });

  it("CA-7: editar un post sin imagen para ponerle una la crea", async () => {
    const created = await save(a, { titulo: title(), texto: BODY, dia: FUTURE, hora: "09:00" });
    const id = created.id as string;
    await save(a, { id, titulo: "Con imagen ahora", texto: BODY, dia: FUTURE, hora: "09:00", ...(await picture(a, "Ahora sí")) });
    const saved = (await row(a, id))!;
    expect(saved.image_path).toMatch(new RegExp(`^${a.id}/linkedin/`));
    expect((await download(a, saved.image_path!)).error).toBeNull();
  });
});

describe("avisos de día repetido (CA-8)", () => {
  it("CA-8: el segundo post pendiente el mismo día se guarda y trae `aviso` con el título del primero", async () => {
    const day = addDays(todayISO(), 20);
    const [first, second, other] = [title("Primero"), title("Segundo"), title("Otro día")];

    const one = await save(a, { titulo: first, texto: BODY, dia: day, hora: "09:00" });
    expect(one).not.toHaveProperty("aviso");
    const two = await save(a, { titulo: second, texto: BODY, dia: day, hora: "13:00" });
    expect(two.aviso).toBe(`Ya hay otro post pendiente ese día: «${first}»`);
    expect(await row(a, two.id as string)).toMatchObject({ title: second, publish_date: day });
    const three = await save(a, { titulo: other, texto: BODY, dia: addDays(day, 1), hora: "09:00" });
    expect(three).not.toHaveProperty("aviso");
  });

  it("CA-8: editar un post no lo avisa de sí mismo, y un publicado ese día no cuenta", async () => {
    const day = addDays(todayISO(), 25);
    const created = await save(a, { titulo: title(), texto: BODY, dia: day, hora: "09:00" });
    const again = await save(a, { id: created.id, titulo: "Reescrito", texto: BODY, dia: day, hora: "10:00" });
    expect(again).not.toHaveProperty("aviso");

    await a.db.from("linkedin_posts").update({ published_at: new Date().toISOString() }).eq("id", created.id as string);
    const next = await save(a, { titulo: title(), texto: BODY, dia: day, hora: "12:00" });
    expect(next).not.toHaveProperty("aviso");
  });

  it("CA-8: el aviso es por cuenta: el post pendiente de otro usuario ese día no cuenta", async () => {
    const day = addDays(todayISO(), 30);
    await save(a, { titulo: title(), texto: BODY, dia: day, hora: "09:00" });
    expect(await save(b, { titulo: title(), texto: BODY, dia: day, hora: "09:00" })).not.toHaveProperty("aviso");
  });
});

describe("los diseños se alternan (spec 028)", () => {
  it("no deja repetir el diseño de un post cercano, dice cuáles quedan, y avisa si cambiar el día los junta", async () => {
    const user = await createTestUser("linkedin-alternar");
    extra.push(user);
    const post = (n: number, design: Design) =>
      save(user, { titulo: title(), texto: BODY, dia: addDays(todayISO(), n), hora: "09:00", imagen: IMAGES[design], imagen_descripcion: design });
    await post(1, "cambio");
    await post(2, "mapa");
    expect((await post(3, "cambio")).error).toMatch(/se alternan: usa «esquema» o «chats» o «editor»/);
    expect(await rowCount(user)).toBe(2);
    await post(3, "editor");
    const last = await post(4, "cambio");
    expect(last).toHaveProperty("id");
    expect((await row(user, last.id as string))!.image_path).toContain("/cambio-1-");

    const moved = await save(user, { id: last.id, dia: addDays(todayISO(), 1), hora: "10:00" });
    expect(moved.aviso).toContain("queda junto a otro igual");
    const seen = (await call(user, "ver_posts_linkedin", {})).posts as Array<{ diseno: string }>;
    expect(seen.map((p) => p.diseno)).toEqual(["cambio", "cambio", "mapa", "editor"]);
  });
});

describe("cuentas separadas (CA-9)", () => {
  it("CA-9: B no puede editar, ver, publicar ni borrar el post de A, y el post y su archivo siguen igual", async () => {
    const mine = await save(a, { titulo: title("De A"), texto: BODY, dia: FUTURE, hora: "09:00", ...(await picture(a, "Imagen de A")) });
    const id = mine.id as string;
    const before = (await row(a, id))!;
    const counts = { a: await noticeCount(a), b: await noticeCount(b), rowsB: await rowCount(b), filesB: await files(b) };

    expect(await save(b, { id, titulo: "Lo de B", texto: "Texto de B", dia: FUTURE, hora: "08:00" })).toEqual({ error: "Post no encontrado" });
    expect(await save(b, { id, titulo: "Lo de B", texto: "Texto de B", dia: FUTURE, hora: "08:00", imagen: ANY_IMAGE, imagen_descripcion: "De B" })).toEqual({
      error: "Post no encontrado",
    });
    expect(await save(b, { id: randomUUID(), titulo: "Inexistente", texto: "Texto", dia: FUTURE, hora: "08:00" })).toEqual({ error: "Post no encontrado" });

    const seenByB = await call(b, "ver_posts_linkedin", {});
    expect((seenByB.posts as Array<{ id: string }>).map((p) => p.id)).not.toContain(id);
    expect(JSON.stringify(seenByB)).not.toContain("De A");

    // Las acciones de la app no hacen nada con una id ajena (RLS): da igual si devuelven error o nada.
    await runAsUser(b.email, () => setPostPublished(id, true)).catch(() => undefined);
    await runAsUser(b.email, () => deleteLinkedinPost(id)).catch(() => undefined);

    expect(await row(a, id)).toEqual(before);
    expect((await download(a, before.image_path!)).error).toBeNull();
    expect({ a: await noticeCount(a), b: await noticeCount(b), rowsB: await rowCount(b), filesB: await files(b) }).toEqual(counts);
  });
});

describe("ver_posts_linkedin (CA-10)", () => {
  it("CA-10: devuelve los 3 pendientes y solo los 10 publicados más recientes, con el texto completo", async () => {
    const user = await createTestUser("linkedin-lista");
    extra.push(user);
    const pendingDays: Record<string, number> = { "Pendiente 1": 3, "Pendiente 2": 1, "Pendiente 3": 2 };
    for (const [t, days] of Object.entries(pendingDays)) {
      await seedPost(user, { title: t, publish_date: addDays(todayISO(), days), reason: t === "Pendiente 1" ? "Por la mañana" : null });
    }
    const published: string[] = [];
    for (let n = 1; n <= 12; n++) {
      const t = `Publicado ${String(n).padStart(2, "0")}`;
      published.push(t);
      // El 12 es el más reciente; el 1 y el 2 son los dos más antiguos y no deben salir.
      await seedPost(user, { title: t, publish_date: addDays(todayISO(), -n), published_at: new Date(Date.UTC(2026, 10, n, 10)).toISOString() });
    }

    const out = await call(user, "ver_posts_linkedin", {});
    expect(out.hoy).toBe(todayISO());
    const posts = out.posts as Array<Record<string, unknown>>;
    expect(posts).toHaveLength(13);
    const titles = posts.map((p) => p.titulo);
    expect(titles.filter((t) => String(t).startsWith("Pendiente")).sort()).toEqual(["Pendiente 1", "Pendiente 2", "Pendiente 3"]);
    expect(titles.filter((t) => String(t).startsWith("Publicado")).sort()).toEqual(published.slice(2).sort());

    const sample = posts.find((p) => p.titulo === "Pendiente 1")!;
    expect(Object.keys(sample).sort()).toEqual(["dia", "diseno", "hora", "id", "motivo", "publicado", "publicado_el", "tiene_imagen", "texto", "titulo"]);
    expect(sample).toMatchObject({ texto: BODY, dia: addDays(todayISO(), 3), motivo: "Por la mañana", tiene_imagen: false, publicado: false, publicado_el: null });
    expect(String(sample.texto)).toContain("\n\n");
    expect(String(sample.hora)).toMatch(/^14:30(:00)?$/);
    const done = posts.find((p) => p.titulo === "Publicado 12")!;
    expect(done).toMatchObject({ publicado: true, motivo: null });
    expect(new Date(done.publicado_el as string).toISOString()).toBe(new Date(Date.UTC(2026, 10, 12, 10)).toISOString());

    // Los pendientes, por día.
    const order = posts.filter((p) => p.publicado === false).map((p) => p.dia);
    expect(order).toEqual([...order].sort());
  });

  it("CA-10: dice si el post tiene imagen", async () => {
    const t = title();
    await save(a, { titulo: t, texto: BODY, dia: FUTURE, hora: "09:00", ...(await picture(a, "Con imagen")) });
    const out = await call(a, "ver_posts_linkedin", {});
    expect((out.posts as Array<Record<string, unknown>>).find((p) => p.titulo === t)).toMatchObject({ tiene_imagen: true });
  });

  it("CA-10: sin posts devuelve posts: []", async () => {
    const user = await createTestUser("linkedin-vacio");
    extra.push(user);
    expect(await call(user, "ver_posts_linkedin", {})).toEqual({ hoy: todayISO(), posts: [] });
  });

  it("CA-10: listPostsForClaude da lo mismo que la herramienta", async () => {
    const [direct, viaTool] = [await runAsUser(a.email, () => listPostsForClaude()), (await call(a, "ver_posts_linkedin", {})).posts];
    expect(direct).toEqual(viaTool);
  });
});

describe("publicar y borrar desde la app (CA-11)", () => {
  it("CA-11: marcar como publicado pone published_at, volver a pendiente lo anula y borrar quita la fila y el PNG", async () => {
    const created = await save(a, { titulo: title(), texto: BODY, dia: FUTURE, hora: "09:00", ...(await picture(a, "Para borrar")) });
    const id = created.id as string;
    const { image_path: path } = (await row(a, id))!;
    expect(path).not.toBeNull();

    const start = Date.now();
    expect(await runAsUser(a.email, () => setPostPublished(id, true))).toBeUndefined();
    const published = (await row(a, id))!;
    expect(published.published_at).not.toBeNull();
    expect(Math.abs(new Date(published.published_at!).getTime() - start)).toBeLessThan(60_000);

    expect(await runAsUser(a.email, () => setPostPublished(id, false))).toBeUndefined();
    expect((await row(a, id))!.published_at).toBeNull();

    expect((await download(a, path!)).error).toBeNull();
    expect(await runAsUser(a.email, () => deleteLinkedinPost(id))).toBeUndefined();
    expect(await row(a, id)).toBeNull();
    expect((await download(a, path!)).error).not.toBeNull();
    expect(await files(a)).not.toContain(path!.split("/").pop());
  });

  it("CA-11: borrar un post sin imagen quita la fila", async () => {
    const created = await save(a, { titulo: title(), texto: BODY, dia: FUTURE, hora: "09:00" });
    await runAsUser(a.email, () => deleteLinkedinPost(created.id as string));
    expect(await row(a, created.id as string)).toBeNull();
  });
});

describe("calendario global (CA-12)", () => {
  it("CA-12: el pendiente de mañana y el publicado de hoy salen en el área Contenido, enlazados a la pestaña", async () => {
    const user = await createTestUser("linkedin-cal");
    extra.push(user);
    const today = todayISO();
    const tomorrow = addDays(today, 1);
    const [pendingTitle, publishedTitle, farTitle] = [title("Mañana"), title("Hoy"), title("Lejano")];
    const pending = await seedPost(user, { title: pendingTitle, publish_date: tomorrow, publish_time: "14:30" });
    const published = await seedPost(user, { title: publishedTitle, publish_date: today, publish_time: "09:15", published_at: new Date().toISOString() });
    await seedPost(user, { title: farTitle, publish_date: addDays(today, 40) });

    const items = (await runAsUser(user.email, () => getCalendarItems(today, tomorrow))).filter((i) => (i.type as string) === "post");
    expect(items).toHaveLength(2);
    expect(items.find((i) => i.id === pending.id)).toMatchObject({
      day: tomorrow,
      area: "contenido",
      href: "/contenido/linkedin",
      title: `Publicar en LinkedIn «${pendingTitle}»`,
      subtitle: "A las 14:30",
      done: false,
    });
    expect(items.find((i) => i.id === published.id)).toMatchObject({
      day: today,
      area: "contenido",
      href: "/contenido/linkedin",
      title: `Publicar en LinkedIn «${publishedTitle}»`,
      done: true,
    });
    expect(items.find((i) => i.id === published.id)!.subtitle).toMatch(/^A las 0?9:15$/);

    // Claude también lo ve en ver_calendario.
    const viaTool = (await call(user, "ver_calendario", { desde: today, hasta: tomorrow })) as unknown as Array<{ id: string; title: string; area: string }>;
    expect(viaTool.find((i) => i.id === pending.id)).toMatchObject({ area: "contenido", title: `Publicar en LinkedIn «${pendingTitle}»` });
  });

  it("CA-12: el calendario de B no incluye los posts de A", async () => {
    const t = title("Solo de A");
    await save(a, { titulo: t, texto: BODY, dia: FUTURE, hora: "09:00" });
    const items = await runAsUser(b.email, () => getCalendarItems(FUTURE, FUTURE));
    expect(items.map((i) => i.title).join("|")).not.toContain(t);
  });
});

describe("lo que pinta la pestaña (CA-15)", () => {
  it("CA-15: getLinkedinPosts pone primero los pendientes por fecha y luego los publicados, con su estado y la URL firmada", async () => {
    const user = await createTestUser("linkedin-pantalla");
    extra.push(user);
    const today = todayISO();
    const near = await save(user, { titulo: title("Cercano"), texto: BODY, dia: addDays(today, 1), hora: "09:00", ...(await picture(user, "Con imagen")) });
    const far = await seedPost(user, { title: title("Lejano"), publish_date: addDays(today, 9) });
    const lost = await seedPost(user, { title: title("Pasado"), publish_date: addDays(today, -3) });
    const oldDone = await seedPost(user, { title: title("Publicado antiguo"), publish_date: addDays(today, -9), published_at: "2026-11-01T10:00:00Z" });
    const newDone = await seedPost(user, { title: title("Publicado reciente"), publish_date: addDays(today, -2), published_at: "2026-12-01T10:00:00Z" });

    const posts = await runAsUser(user.email, () => getLinkedinPosts());
    // Los pendientes por fecha (el más próximo arriba), incluido el que pasó; después los publicados, el más reciente arriba.
    expect(posts.map((p) => p.id)).toEqual([lost.id, near.id, far.id, newDone.id, oldDone.id]);
    expect(posts.map((p) => p.state)).toEqual(["paso", "pendiente", "pendiente", "publicado", "publicado"]);
    const withImage = posts.find((p) => p.id === near.id)!;
    expect(withImage.imageUrl).toMatch(/^https?:\/\//);
    expect(withImage.image_alt).toBe("Con imagen");
    expect(posts.find((p) => p.id === far.id)!.imageUrl).toBeNull();
    expect(posts.find((p) => p.id === near.id)!.body).toBe(BODY);
  });
});
