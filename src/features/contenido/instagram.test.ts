// Publicaciones de Instagram para vender (spec 026): qué se acepta, cómo se dibuja y cómo se publica.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exchangeInstagramCode, instagramAuthorizeUrl, InstagramError, isInstagramUrl, publishToInstagram } from "./instagram-api";
import type { DesignPost } from "./design-rotation";
import { clashes, designFileName, designOf, INSTAGRAM_DESIGNS, INSTAGRAM_LOOKS, pickDesign } from "./instagram-design";
import { drawSlide, slideTurn } from "./instagram-image";
import { paintTitle } from "./instagram-kit";
import { hashtagsIn, InstagramPostInput, SlideInput, slideOrderError } from "./instagram-input";
import { fit, label, OWNER_SIGNATURE } from "./linkedin-image";
import { expiryWarning } from "./linkedin-publish";
import { scheduleError } from "./linkedin-publish-logic";
import { decryptToken, encryptToken } from "./linkedin-token";

// Dos carruseles enteros: entre los dos salen todos los tipos y todas las pantallas del móvil.
const webs = [
  {
    tipo: "portada",
    titular: "Tú cierras. Te siguen buscando.",
    destacado: "buscando.",
    etiqueta: "Webs para negocios",
    pantalla: {
      vista: "busqueda",
      hora: "23:04",
      consulta: "tarta para el sábado",
      resultados: [
        { nombre: "Tu pastelería", detalle: "Cerrado · Sin página web", estado: "mal" },
        { nombre: "Otra pastelería", detalle: "Encarga online", estado: "bien" },
      ],
    },
  },
  {
    tipo: "pantalla",
    titular: "Esto es lo que ve de ti hoy",
    pantalla: { vista: "ficha", hora: "23:05", negocio: "Tu pastelería", faltan: ["Horario", "Carta", "Web"] },
    notas: ["¿Abre el sábado?", "¿Hacen tartas por encargo?", "No lo sabe. Y mira otra."],
    tono: "mal",
  },
  {
    tipo: "pantalla",
    titular: "Y esto, lo que podría ver",
    pantalla: { vista: "web", hora: "23:05", foto: "tarta", titulo: "Tartas por encargo", detalle: "Sábados abierto, de 9:00 a 14:00", boton: "Encargar una tarta", fotos: ["bizcocho", "cupcake"], color: "rosa" },
    notas: ["Qué vendes, con fotos", "Cuándo abres", "Un botón para pedir"],
  },
  {
    tipo: "aviso",
    titular: "Te pueden encargar mientras duermes",
    destacado: "duermes",
    foto: "bizcocho",
    aviso: { titulo: "Nuevo encargo · 23:06", lineas: ["Bizcocho, 12 raciones", "Recoge el sábado a las 11:00"] },
    pie: "Por la mañana lo tienes apuntado.",
  },
  {
    tipo: "pasos",
    titular: "No tienes que saber de tecnología",
    destacado: "tecnología",
    pasos: [
      { texto: "Me cuentas tu día", detalle: "Qué te preguntan siempre", muestra: "¿Abrís el sábado?" },
      { texto: "Preparo tu web", detalle: "La revisas antes de publicarla", foto: "cafe" },
      { texto: "Te enseño a usarla", detalle: "Cambias el horario tú", muestra: "9:00 a 14:00" },
    ],
  },
  { tipo: "cierre" },
];
const citas = [
  { tipo: "portada", titular: "Suena el teléfono y tienes las manos llenas", destacado: "manos llenas", etiqueta: "Citas por WhatsApp", foto: "taller" },
  {
    tipo: "lista",
    titular: "Lo que se queda sin contestar",
    destacado: "sin contestar",
    filas: [
      { texto: "La llamada en plena faena", detalle: "No puedes soltar lo que haces", icono: "smartphone" },
      { texto: "El mensaje de las diez", detalle: "Lo ves al día siguiente", icono: "message-circle" },
      { texto: "El cambio de hora", detalle: "Se te olvida apuntarlo", icono: "calendar" },
    ],
  },
  {
    tipo: "pantalla",
    titular: "Tu WhatsApp da la cita solo",
    destacado: "solo",
    pantalla: {
      vista: "chat",
      hora: "21:42",
      negocio: "Tu taller",
      mensajes: [
        { de: "cliente", texto: "Hola, ¿tenéis hueco esta semana para una revisión?" },
        { de: "asistente", texto: "¡Hola! Sí: jueves a las 10:00 o viernes a las 16:30. ¿Cuál prefieres?" },
        { de: "cliente", texto: "El jueves" },
        { de: "asistente", texto: "Hecho, te espero el jueves a las 10:00." },
      ],
    },
    notas: ["Contesta al momento", "Solo ofrece huecos libres"],
  },
  {
    tipo: "comparacion",
    titular: "Lo mismo, sin parar de trabajar",
    destacado: "sin parar",
    antes: { puntos: ["Paras para coger el teléfono", "Apuntas la cita en un papel", "Llamas para recordarla"] },
    despues: { etiqueta: "Con el asistente", puntos: ["Contesta él por WhatsApp", "La cita queda en tu agenda", "El recordatorio sale solo"] },
  },
  {
    tipo: "pantalla",
    titular: "Llegas y lo tienes ordenado",
    pantalla: {
      vista: "panel",
      hora: "08:55",
      titulo: "Citas de hoy",
      filas: [
        { texto: "Revisión", detalle: "Confirmada", valor: "10:00", estado: "bien" },
        { texto: "Cambio de aceite", detalle: "Confirmada", valor: "11:30", estado: "bien" },
        { texto: "Frenos", detalle: "Ha pedido otro día", valor: "13:00", estado: "mal" },
      ],
    },
    notas: ["Quién viene y a qué", "Quién ha cambiado"],
  },
  { tipo: "cierre" },
];
/** Los textos más largos que se aceptan: nada puede salirse. */
const long = (n: number) => "Preparamos presupuestos automáticos mientras trabajas tranquilamente cada mañana con tus clientes habituales".slice(0, n).trim();
const largo = [
  { tipo: "portada", titular: long(60), destacado: "automáticos", etiqueta: long(28), pantalla: { vista: "panel", titulo: long(26), filas: Array(4).fill({ texto: long(22), detalle: long(26), valor: "Pendiente", estado: "mal" }) } },
  { tipo: "lista", titular: long(60), filas: Array(4).fill({ texto: long(40), detalle: long(48), icono: "clock" }) },
  { tipo: "pantalla", titular: long(60), tono: "mal", pantalla: { vista: "chat", negocio: long(24), mensajes: Array(4).fill({ de: "asistente", texto: long(90) }) }, notas: Array(3).fill(long(44)) },
  { tipo: "comparacion", titular: long(60), antes: { puntos: Array(3).fill(long(44)) }, despues: { etiqueta: long(18), puntos: Array(3).fill(long(44)) } },
  { tipo: "aviso", titular: long(60), foto: "mesa", aviso: { titulo: long(34), lineas: [long(42), long(42)] }, pie: long(70) },
  { tipo: "pasos", titular: long(60), pasos: Array(3).fill({ texto: long(30), detalle: long(44), muestra: long(18) }) },
  { tipo: "cierre", titular: long(60), apoyo: long(104), palabra: "PRESUPUESTOSYA", nota: long(60) },
];
const corto = [
  { tipo: "portada", titular: "¿Abres hoy?", foto: "pizarra" },
  { tipo: "pantalla", titular: "Lo busca así", pantalla: { vista: "busqueda", consulta: "bar cerca", resultados: [{ nombre: "Tu bar", detalle: "Sin web" }, { nombre: "Otro bar", detalle: "Con carta" }] }, notas: ["Y no te ve"] },
  { tipo: "comparacion", titular: "Hoy y mañana", antes: { puntos: ["Papel", "Prisas"] }, despues: { etiqueta: "Después", puntos: ["Orden", "Calma"] } },
  { tipo: "aviso", titular: "Te avisa", foto: "cafe", aviso: { titulo: "Nueva reserva", lineas: ["Mesa para dos"] } },
  { tipo: "lista", titular: "Dos cosas", filas: [{ texto: "La carta", icono: "file-text" }, { texto: "El horario", icono: "clock" }] },
  { tipo: "pasos", titular: "Dos pasos", pasos: [{ texto: "Hablamos" }, { texto: "Lo pruebas", foto: "mesa" }] },
  { tipo: "cierre" },
];
const slidesOf = (images: unknown[]) => images.map((imagen) => ({ imagen, descripcion: "Descripción" }));
const post = (extra = {}) => ({
  titulo: "Llamadas perdidas",
  servicio: "citas",
  texto: "Hola\n\n#pymes #whatsapp",
  diapositivas: slidesOf(webs),
  dia: "2027-01-04",
  hora: "19:00",
  ...extra,
});
const issue = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) => result.error?.issues[0]?.message;

describe("lo que se acepta de Claude (CA-1)", () => {
  it("un post entero vale; sin id, todo es obligatorio; con id, solo lo que cambia", () => {
    expect(InstagramPostInput.safeParse(post()).success).toBe(true);
    expect(issue(InstagramPostInput.safeParse(post({ diapositivas: undefined })))).toMatch(/Faltan las imágenes/);
    expect(InstagramPostInput.safeParse({ id: "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e", hora: "10:00" }).success).toBe(true);
  });

  it("rechaza más de 5 hashtags, más de 10 imágenes, un texto largo y un tipo que no vende", () => {
    expect(hashtagsIn("C# mola #a #b_1\n#ñu")).toEqual(["#a", "#b_1", "#ñu"]);
    expect(issue(InstagramPostInput.safeParse(post({ texto: "#a #b #c #d #e #f" })))).toMatch(/Demasiados hashtags/);
    expect(issue(InstagramPostInput.safeParse(post({ texto: "a".repeat(2201) })))).toMatch(/2200/);
    expect(issue(InstagramPostInput.safeParse(post({ diapositivas: slidesOf([webs[0], ...Array(9).fill(webs[1]), webs[5]]) })))).toMatch(/10 imágenes/);
    expect(SlideInput.safeParse({ tipo: "dibujo", titular: "x" }).success).toBe(false);
  });

  it("el cierre lleva la oferta del usuario por defecto", () => {
    expect(SlideInput.parse({ tipo: "cierre" })).toMatchObject({ titular: "¿Qué le falta a tu negocio?", palabra: "AUDITORÍA" });
  });

  it("la portada lleva una pantalla o una foto, y el destacado sale del titular", () => {
    const cover = { tipo: "portada", titular: "Tú cierras" };
    expect(issue(SlideInput.safeParse(cover))).toMatch(/una de las dos/);
    expect(issue(SlideInput.safeParse({ ...cover, foto: "tarta", pantalla: webs[0].pantalla }))).toMatch(/una de las dos/);
    expect(issue(SlideInput.safeParse({ ...cover, foto: "tarta", destacado: "abres" }))).toMatch(/no está en el titular/);
    expect(SlideInput.safeParse({ ...cover, foto: "tarta", destacado: "cierras" }).success).toBe(true);
  });
});

describe("orden visual (spec 027)", () => {
  it("empieza por la portada, enseña algo y termina con el cierre", () => {
    expect(slideOrderError(webs.map((s) => s.tipo as SlideInput["tipo"]))).toBeNull();
    expect(slideOrderError(citas.map((s) => s.tipo as SlideInput["tipo"]))).toBeNull();
    expect(slideOrderError(["pantalla", "cierre"])).toMatch(/empieza con la portada/);
    expect(slideOrderError(["portada", "portada", "cierre"])).toMatch(/empieza con la portada/);
    expect(slideOrderError(["portada", "pantalla"])).toMatch(/termina con el cierre/);
    expect(slideOrderError(["portada", "lista", "cierre"])).toMatch(/enseñar algo/);
    expect(slideOrderError(["portada", "pantalla", "lista", "comparacion", "pasos", "cierre"])).toMatch(/solo con texto/);
    expect(slideOrderError(["aviso"])).toBeNull();
    expect(slideOrderError(["lista"])).toMatch(/imagen suelta/);
    expect(issue(InstagramPostInput.safeParse(post({ diapositivas: slidesOf([webs[1], webs[5]]) })))).toMatch(/empieza con la portada/);
  });

  it("los fondos se alternan, sin dos iguales seguidos, y el cierre siempre lleva el suyo", () => {
    for (let total = 2; total <= 10; total++) {
      const turns = Array.from({ length: total }, (_, i) => slideTurn(i + 1, total));
      expect(turns[0]).toBe(0);
      expect(turns.at(-1)).toBe(2);
      expect(turns.every((t, i) => t !== turns[i - 1])).toBe(true);
    }
  });
});

describe("imágenes (CA-2)", () => {
  // Cada diseño con sus dos juegos de colores; para no dibujarlo todo dos veces, cada carrusel va en uno.
  const all = INSTAGRAM_DESIGNS.flatMap((design) =>
    Object.entries({ webs, citas, largo, corto }).flatMap(([name, slides], n) =>
      slides.map((slide, i) => ({ design, look: n % INSTAGRAM_LOOKS, name, slide, i, total: slides.length, tipo: slide.tipo })),
    ),
  );
  it.each(all)("dibuja $design $name $i «$tipo» en 1080×1350", async ({ design, look, name, slide, i, total }) => {
    const file = await drawSlide(SlideInput.parse(slide), OWNER_SIGNATURE, { design, look, index: i + 1, total });
    const image = await loadImage(file);
    expect([image.width, image.height]).toEqual([1080, 1350]);
    // Para revisarlas a ojo: VER_IMAGENES=<carpeta>.
    if (process.env.VER_IMAGENES) {
      mkdirSync(process.env.VER_IMAGENES, { recursive: true });
      writeFileSync(join(process.env.VER_IMAGENES, `${design}-${name}-${i + 1}-${slide.tipo}.jpg`), file);
    }
  });
});

describe("titulares con destacado (spec 029)", () => {
  // La firma y el número de página se pintan antes, alineados a la derecha: no puede arrastrar al titular.
  it.each([undefined, "#000000"])("quedan dentro del margen aunque lo anterior fuera a la derecha (caja: %s)", (caja) => {
    const x = createCanvas(1080, 600).getContext("2d");
    label(x, "1 / 6", "strong", 32, "#000000", 1000, 40, "right");
    x.clearRect(0, 0, 1080, 600);
    paintTitle(x, fit(x, "Lo mismo, sin parar de trabajar", "title", 92, 900, 3, 1.08, -0.03), { fg: "#000000", accent: "#ff0000", box: caja }, "sin parar", 84, 60);
    const inked = (left: number, width: number) => x.getImageData(left, 0, width, 600).data.some((v, i) => i % 4 === 3 && v > 0);
    expect(inked(0, 70)).toBe(false);
    expect(inked(70, 60)).toBe(true);
    expect(inked(1000, 80)).toBe(false);
  });
});

describe("los diseños se alternan (spec 029)", () => {
  type Post = Omit<DesignPost, "image_path"> & { image_paths: string[] };
  const day = (n: number) => `2027-01-${String(n).padStart(2, "0")}`;
  const made = (n: number, file: string): Post => ({ id: `p${n}`, publish_date: day(n), publish_time: "20:00:00", image_paths: [`u/instagram/${file}`] });
  const slot = (n: number, id: string | null = null) => ({ id, day: day(n), time: "20:00" });

  it("los posts anteriores cuentan como «movil»", () => {
    expect(designOf("u/instagram/0b8e7a0e.jpg")).toEqual({ design: "movil", look: 0 });
    expect(designOf(null)).toBeNull();
  });

  it("los tres primeros posts, que eran iguales, quedan distintos sin tocar el programado", () => {
    const posts = [made(4, "a.jpg"), made(6, "b.jpg"), made(8, "c.jpg")];
    const second = pickDesign(posts, slot(6, "p6"));
    posts[1] = made(6, designFileName(second.design, second.look, "x"));
    const third = pickDesign(posts, slot(8, "p8"));
    expect(new Set(["movil", second.design, third.design]).size).toBe(3);
  });

  it("una tanda no repite diseño en tres posts seguidos ni colores al volver a salir, y los usa todos", () => {
    const posts: Post[] = [];
    const used: Array<{ design: string; look: number }> = [];
    for (let n = 1; n <= 24; n++) {
      const next = pickDesign(posts, slot(n));
      expect(used.slice(-2).map((u) => u.design)).not.toContain(next.design);
      expect(used.findLast((u) => u.design === next.design)?.look).not.toBe(next.look);
      used.push(next);
      posts.push(made(n, designFileName(next.design, next.look, "x")));
    }
    expect(new Set(used.slice(0, 4).map((u) => u.design)).size).toBe(4);
  });

  it("al redibujar un post conserva su diseño, y al cambiarlo de día avisa si queda junto a otro igual", () => {
    const posts = [made(1, "revista-0-x.jpg"), made(3, "cartel-1-x.jpg"), made(5, "chat-0-x.jpg"), made(7, "revista-1-x.jpg")];
    expect(pickDesign(posts, slot(3, "p3"))).toEqual({ design: "cartel", look: 1 });
    expect(clashes(posts, slot(7, "p7"))).toBe(false);
    expect(clashes(posts, slot(2, "p7"))).toBe(true);
  });
});

describe("publicar (CA-3 y CA-4)", () => {
  type Call = { url: string; body?: Record<string, unknown>; auth?: string };
  let calls: Call[];
  let grant: Record<string, unknown>;
  let accounts: Array<Record<string, string>>;
  let publish: () => Response | Promise<Response>;
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  beforeEach(() => {
    calls = [];
    grant = { access_token: "nuevo" };
    accounts = [{ id: "ig", username: "cuenta" }];
    publish = () => json({ id: "media" });
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      calls.push({ url, body: typeof init.body === "string" ? JSON.parse(init.body) : undefined, auth: (init.headers as Record<string, string> | undefined)?.Authorization });
      if (url.endsWith("/media_publish")) return publish();
      if (url.endsWith("/media")) return json({ id: `c${calls.length}` });
      if (url.includes("status_code")) return json({ status_code: "FINISHED" });
      if (url.includes("permalink")) return json({ permalink: "https://www.instagram.com/p/abc/" });
      if (url.includes("/oauth/access_token")) return json(grant);
      return json({ data: accounts });
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const image = (n: number) => ({ url: `https://x.test/${n}.jpg`, alt: `Imagen ${n}` });

  it("un carrusel manda sus imágenes en orden, el texto solo en el conjunto y publica una vez", async () => {
    expect(await publishToInstagram("t", "ig", "Texto", [image(1), image(2)])).toBe("https://www.instagram.com/p/abc/");
    const posts = calls.filter((c) => c.body);
    expect(posts.map((c) => c.body)).toEqual([
      { image_url: "https://x.test/1.jpg", alt_text: "Imagen 1", is_carousel_item: true },
      { image_url: "https://x.test/2.jpg", alt_text: "Imagen 2", is_carousel_item: true },
      { media_type: "CAROUSEL", children: "c1,c2", caption: "Texto" },
      { creation_id: expect.any(String) },
    ]);
    expect(calls.every((c) => c.auth === "Bearer t" && !c.url.includes("access_token"))).toBe(true);
  });

  it("una sola imagen va sin carrusel", async () => {
    await publishToInstagram("t", "ig", "Texto", [image(1)]);
    expect(calls[0].body).toEqual({ image_url: "https://x.test/1.jpg", alt_text: "Imagen 1", caption: "Texto" });
  });

  it("si se corta al publicar no se sabe si salió; si Instagram lo rechaza, sí", async () => {
    const failure = () => publishToInstagram("t", "ig", "Texto", [image(1)]).catch((e: InstagramError) => e) as Promise<InstagramError>;
    publish = () => Promise.reject(new Error("corte"));
    expect((await failure()).unknown).toBe(true);
    publish = () => json({}, 500);
    expect((await failure()).unknown).toBe(true);
    publish = () => json({ error: { code: 190, message: "x" } }, 400);
    expect(await failure()).toMatchObject({ unknown: false, message: expect.stringMatching(/vuelve a conectar/) });
    expect(calls.filter((c) => c.url.endsWith("/media_publish"))).toHaveLength(3);
  });

  it("canjea el código: sin caducidad si Meta no la da, y solo con una cuenta compartida", async () => {
    const exchange = () => exchangeInstagramCode("codigo", "https://root.test/vuelta", { id: "1", secret: "x" });
    expect(await exchange()).toEqual({ token: "nuevo", expiresAt: "9999-12-30T00:00:00.000Z", igUserId: "ig", name: "cuenta" });
    grant = { access_token: "nuevo", expires_in: 86_400 };
    expect(new Date((await exchange()).expiresAt).getTime() - Date.now()).toBeLessThanOrEqual(86_400_000);
    accounts = [];
    await expect(exchange()).rejects.toMatchObject({ step: "perfil" });
    accounts = [{ id: "1" }, { id: "2" }];
    await expect(exchange()).rejects.toMatchObject({ step: "varias" });
  });
});

describe("conexión (CA-5)", () => {
  it("pide los permisos con la configuración de la app de Meta", () => {
    const url = new URL(instagramAuthorizeUrl({ id: "1", configId: "2" }, "https://root.test/api/instagram/callback", "s"));
    expect(url.origin + url.pathname).toBe("https://www.facebook.com/dialog/oauth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ client_id: "1", config_id: "2", response_type: "code", override_default_response_type: "true", state: "s" });
  });

  it("el permiso de una red no se abre con la clave de la otra", () => {
    const stored = encryptToken("t", "secreto", "u", "instagram-token");
    expect(decryptToken(stored, "secreto", "u", "instagram-token")).toBe("t");
    expect(() => decryptToken(stored, "secreto", "u")).toThrow();
  });

  it("avisa de la caducidad a 7 y 1 día, y nunca si no caduca", () => {
    expect(expiryWarning("Instagram", "2027-01-08T12:00:00Z", "2027-01-01")?.title).toBe("Tu permiso de Instagram caduca en 7 días");
    expect(expiryWarning("Instagram", "9999-12-30T00:00:00.000Z", "2027-01-01")).toBeNull();
    expect(expiryWarning("Instagram", undefined, "2027-01-01")).toBeNull();
  });

  it("los avisos nombran su red y solo se enlaza a Instagram", () => {
    expect(scheduleError(null, new Date(), new Date(), "Instagram")).toBe("Conecta Instagram en Ajustes");
    expect(isInstagramUrl("https://www.instagram.com/p/a/")).toBe(true);
    expect(isInstagramUrl("https://instagram.com.malo.test/p/a/")).toBe(false);
  });
});
