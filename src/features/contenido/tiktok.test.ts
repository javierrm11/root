// Ideas de la víspera y guion de TikTok (spec 025): reglas puras.
import { describe, expect, it } from "vitest";
import type { ContentIdea, Video, VideoScene } from "@/lib/types";
import { VideoIdeasInput, VideoScriptInput, captionText, fromScenes, toScenes } from "./tiktok-input";
import { nextVideoDay, resolveVideoDays, slotDayLabel, slotNotice, splitIdeas, timedScenes, videoSlots } from "./tiktok-logic";

// 2027-01-03 es domingo; 2027-01-04, lunes.
const SUNDAY = "2027-01-03";
const MONDAY = "2027-01-04";
const MWF = [0, 2, 4];

const idea = (id: string, day: string | null, extra: Partial<ContentIdea> = {}) => ({ id, proposed_for: day, dismissed: false, ...extra }) as ContentIdea;
const video = (day: string, extra: Partial<Video> = {}) =>
  ({ id: "v", title: "Vídeo", publish_date: day, stage: "guion", scenes: null, idea_id: "i1", ...extra }) as Video;

const ideas = (n = 5) => Array.from({ length: n }, (_, i) => ({ titulo: `Idea ${i}`, gancho: "Mira esto", formato: "tutorial", por_que: "Porque sí" }));
const part = (extra = {}) => ({ titulo: "Gancho", segundos: 3, plano: "camara", dices: "Hola", se_ve: "Primer plano", ...extra });
const script = (extra = {}) => ({
  id: "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e",
  partes: [part(), part({ titulo: "Demo", segundos: 20, plano: "pantalla" })],
  descripcion: "Aprende C# en 20 segundos",
  hashtags: ["#ia", "programacion", "python", "chatgpt", "aprende_a_programar"],
  ...extra,
});
const issue = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) => result.error?.issues[0]?.message;

describe("días de vídeo (CA-1)", () => {
  it("sin elegir: lunes, miércoles y viernes para el dueño, ninguno para los demás", () => {
    expect(resolveVideoDays(null, true)).toEqual(MWF);
    expect(resolveVideoDays(null, false)).toEqual([]);
    expect(resolveVideoDays([], true)).toEqual([]);
    expect(resolveVideoDays([4, 0, 4, 9, Number.NaN], true)).toEqual([0, 4]);
  });

  it("el siguiente día de vídeo es siempre posterior a hoy", () => {
    expect(nextVideoDay(MWF, SUNDAY)).toBe(MONDAY);
    expect(nextVideoDay(MWF, MONDAY)).toBe("2027-01-06");
    expect(nextVideoDay([0], MONDAY)).toBe("2027-01-11");
    expect(nextVideoDay([], MONDAY)).toBeNull();
  });
});

describe("qué vídeo toca y cómo va (CA-2)", () => {
  const states = (today: string, videos: Video[], list: ContentIdea[]) => videoSlots(today, MWF, videos, list).map((s) => [s.day, s.state]);

  it("pasa por sin ideas, elegir, sin guion y listo", () => {
    expect(states(SUNDAY, [], [])).toEqual([[MONDAY, "sin_ideas"]]);
    expect(states(SUNDAY, [], [idea("i1", MONDAY)])).toEqual([[MONDAY, "elegir"]]);
    expect(states(SUNDAY, [video(MONDAY)], [idea("i1", MONDAY)])).toEqual([[MONDAY, "sin_guion"]]);
    expect(states(SUNDAY, [video(MONDAY, { scenes: [{} as VideoScene] })], [])).toEqual([[MONDAY, "listo"]]);
    expect(states(SUNDAY, [video(MONDAY, { stage: "editar" })], [])).toEqual([[MONDAY, "listo"]]);
  });

  it("el mismo día sigue saliendo hoy, además del siguiente; lo descartado y lo pasado no cuentan", () => {
    const list = [idea("viejo", SUNDAY), idea("fuera", MONDAY, { dismissed: true })];
    expect(states(MONDAY, [], list)).toEqual([
      [MONDAY, "sin_ideas"],
      ["2027-01-06", "sin_ideas"],
    ]);
  });

  it("un día suelto con ideas también sale", () => {
    expect(states(MONDAY, [], [idea("i1", "2027-01-05")]).map(([day]) => day)).toContain("2027-01-05");
  });

  it("el aviso dice lo que falta y nada si está listo", () => {
    const notice = (videos: Video[], list: ContentIdea[]) => slotNotice(videoSlots(SUNDAY, MWF, videos, list)[0], SUNDAY);
    expect(notice([], [])?.title).toBe("Mañana toca vídeo de TikTok");
    expect(notice([], [idea("i1", MONDAY)])?.title).toBe("Elige el vídeo de mañana");
    expect(notice([video(MONDAY)], [])?.url).toBe("/contenido/video/v");
    expect(notice([video(MONDAY, { stage: "grabar" })], [])).toBeNull();
    expect(slotDayLabel(MONDAY, MONDAY)).toBe("hoy");
  });

  it("las no elegidas se separan del banco y de las que se están enseñando", () => {
    const list = [idea("banco", null), idea("viva", MONDAY), idea("vieja", "2026-12-30"), idea("elegida", "2026-12-28")].map((i) => ({ ...i, video: i.id === "elegida" ? {} : null }));
    const { bank, unused } = splitIdeas(list, [{ ideas: [{ id: "viva" }] }]);
    expect(bank.map((i) => i.id)).toEqual(["banco"]);
    expect(unused.map((i) => i.id)).toEqual(["vieja"]);
  });
});

describe("lo que se acepta de Claude (CA-3 y CA-4)", () => {
  it("exactamente 5 ideas, sin repetir", () => {
    expect(VideoIdeasInput.safeParse(ideas()).success).toBe(true);
    expect(issue(VideoIdeasInput.safeParse(ideas(4)))).toBe("Tienen que ser 5 ideas");
    expect(issue(VideoIdeasInput.safeParse([...ideas(4), { ...ideas(1)[0], titulo: "¡IDEA 0!" }]))).toBe("Hay ideas repetidas");
  });

  it("exactamente 5 hashtags, normalizados y distintos", () => {
    const ok = VideoScriptInput.parse(script());
    expect(ok.hashtags).toEqual(["#ia", "#programacion", "#python", "#chatgpt", "#aprende_a_programar"]);
    expect(issue(VideoScriptInput.safeParse(script({ hashtags: ["ia"] })))).toBe("Tienen que ser 5 hashtags");
    expect(issue(VideoScriptInput.safeParse(script({ hashtags: ["ia", "#IA", "a1", "b1", "c1"] })))).toBe("Hay hashtags repetidos");
    expect(VideoScriptInput.safeParse(script({ hashtags: ["ia y más", "a1", "b1", "c1", "d1"] })).success).toBe(false);
  });

  it("la descripción no lleva hashtags (C# sí vale) ni pasa de 2200 letras con ellos", () => {
    expect(issue(VideoScriptInput.safeParse(script({ descripcion: "Mira esto #ia" })))).toMatch(/en su campo/);
    expect(issue(VideoScriptInput.safeParse(script({ descripcion: "a".repeat(2190) })))).toMatch(/2200/);
    expect(captionText("Hola", "#a #b")).toBe("Hola\n\n#a #b");
    expect(captionText(null, null)).toBe("");
  });

  it("rechaza un guion mudo, demasiado largo o con un plano desconocido", () => {
    expect(issue(VideoScriptInput.safeParse(script({ partes: [part({ dices: "" }), part({ dices: "" })] })))).toMatch(/Falta lo que se dice/);
    expect(issue(VideoScriptInput.safeParse(script({ partes: Array.from({ length: 6 }, () => part({ segundos: 120 })) })))).toMatch(/10 minutos/);
    expect(VideoScriptInput.safeParse(script({ partes: [part(), part({ plano: "dron" })] })).success).toBe(false);
  });

  it("las partes se guardan y se vuelven a leer iguales, con sus tiempos", () => {
    const parsed = VideoScriptInput.parse(script({ partes: [part({ nota: "Zoom" }), part({ segundos: 20, texto_pantalla: "3 trucos" })] }));
    const scenes = toScenes(parsed.partes);
    expect(fromScenes(scenes)).toEqual(parsed.partes);
    expect(timedScenes(scenes).map((s) => [s.from, s.to])).toEqual([[0, 3], [3, 23]]);
  });
});
