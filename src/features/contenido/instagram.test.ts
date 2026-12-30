// Publicaciones de Instagram para vender (spec 026): qué se acepta, cómo se dibuja y cómo se publica.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadImage } from "@napi-rs/canvas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exchangeInstagramCode, instagramAuthorizeUrl, InstagramError, isInstagramUrl, publishToInstagram } from "./instagram-api";
import { drawSlide } from "./instagram-image";
import { hashtagsIn, InstagramPostInput, SlideInput } from "./instagram-input";
import { OWNER_SIGNATURE } from "./linkedin-image";
import { expiryWarning } from "./linkedin-publish";
import { scheduleError } from "./linkedin-publish-logic";
import { decryptToken, encryptToken } from "./linkedin-token";

const slides = [
  { tipo: "foto", titular: "¿Cuántas llamadas pierdes al día?", apoyo: "Mientras atiendes a un cliente, otro está llamando.", foto: "cuaderno" },
  { tipo: "lista", titular: "Lo que hoy haces a mano", filas: [{ texto: "Contestar los mismos mensajes", icono: "message-circle" }, { texto: "Apuntar citas en papel", icono: "calendar" }] },
  {
    tipo: "chat",
    titular: "Así contesta mientras trabajas",
    negocio: "Tu taller",
    mensajes: [
      { de: "cliente", texto: "Hola, ¿tenéis hueco esta semana para una revisión?", hora: "21:42" },
      { de: "asistente", texto: "¡Hola! Sí: el jueves a las 10:00 o el viernes a las 16:30. ¿Cuál te viene mejor?", hora: "21:42" },
      { de: "cliente", texto: "El jueves", hora: "21:43" },
      { de: "asistente", texto: "Hecho. Te espero el jueves a las 10:00. El miércoles te lo recuerdo por aquí.", hora: "21:43" },
    ],
  },
  { tipo: "pasos", titular: "Cómo trabajo", pasos: [{ texto: "Miro qué haces a mano", detalle: "20 minutos, sin compromiso" }, { texto: "Te doy tres mejoras", detalle: "En una página y sin tecnicismos" }, { texto: "Lo pruebas antes de decidir" }] },
  { tipo: "cierre", puntos: ["Qué te quita tiempo cada semana", "Tres mejoras concretas para tu negocio", "Cuál haría primero y por qué"] },
];
const post = (extra = {}) => ({
  titulo: "Llamadas perdidas",
  servicio: "citas",
  texto: "Hola\n\n#pymes #whatsapp",
  diapositivas: slides.map((imagen) => ({ imagen, descripcion: "Descripción" })),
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
    expect(issue(InstagramPostInput.safeParse(post({ diapositivas: Array(11).fill({ imagen: slides[0], descripcion: "x" }) })))).toMatch(/10 imágenes/);
    expect(SlideInput.safeParse({ tipo: "dibujo", titular: "x" }).success).toBe(false);
  });

  it("el cierre lleva la oferta del usuario por defecto", () => {
    expect(SlideInput.parse(slides[4])).toMatchObject({ titular: "Auditoría gratis", accion: "Escríbeme AUDITORÍA" });
  });
});

describe("imágenes (CA-2)", () => {
  it.each(slides.map((slide, i) => ({ slide, i, tipo: slide.tipo })))("dibuja «$tipo» en 1080×1350", async ({ slide, i }) => {
    const file = await drawSlide(SlideInput.parse(slide), OWNER_SIGNATURE, i + 1, slides.length);
    const image = await loadImage(file);
    expect([image.width, image.height]).toEqual([1080, 1350]);
    // Para revisarlas a ojo: VER_IMAGENES=<carpeta>.
    if (process.env.VER_IMAGENES) {
      mkdirSync(process.env.VER_IMAGENES, { recursive: true });
      writeFileSync(join(process.env.VER_IMAGENES, `${i + 1}-${slide.tipo}.jpg`), file);
    }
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
