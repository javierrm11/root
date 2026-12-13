// Publicaciones de LinkedIn (spec 015, CA-1 a CA-3): lo que se acepta al guardar un post, cómo se normaliza el texto,
// qué días valen y cómo se enseña el momento de publicarlo. Puro (sin servidor).
import { describe, expect, it } from "vitest";
import { LinkedinPostInput, normalizePostText, postDayError, postWhenLabel } from "./linkedin-input";

const ok = { titulo: "Lo que aprendí con Cache Components", texto: "Primera línea.\n\nSegundo párrafo.", dia: "2026-12-20", hora: "09:00" };
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 627"><rect width="1200" height="627" fill="#112233"/></svg>';
const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";

type Parsed = { success: boolean; error?: { issues: Array<{ message: string; path: PropertyKey[] }> } };
const issue = (result: Parsed) => result.error?.issues[0]?.message;
const parse = (fields: Record<string, unknown>) => LinkedinPostInput.safeParse({ ...ok, ...fields });

describe("LinkedinPostInput (CA-1)", () => {
  it("CA-1: acepta lo mínimo y también todos los campos opcionales", () => {
    expect(LinkedinPostInput.safeParse(ok).success).toBe(true);
    const full = { ...ok, id: uuid, motivo: "Martes a primera hora.", imagen_svg: svg, imagen_descripcion: "Una cifra grande sobre fondo azul" };
    expect(LinkedinPostInput.safeParse(full).success).toBe(true);
  });

  it("CA-1: el título vacío o de solo espacios se rechaza, y el de 121 letras también; el de 120 vale", () => {
    for (const titulo of ["", "   "]) {
      const result = parse({ titulo });
      expect(result.success, JSON.stringify(titulo)).toBe(false);
      expect(issue(result)).toBe("Ponle un título al post");
    }
    const long = parse({ titulo: "a".repeat(121) });
    expect(long.success).toBe(false);
    expect(issue(long)).toBe("El título es demasiado largo (máx. 120 letras)");
    expect(parse({ titulo: "a".repeat(120) }).success).toBe(true);
  });

  it("CA-1: el texto vacío se rechaza, y el de 3 001 letras también; el de 3 000 vale", () => {
    expect(parse({ texto: "" }).success).toBe(false);
    const long = parse({ texto: "a".repeat(3001) });
    expect(long.success).toBe(false);
    expect(issue(long)).toBe("El post es demasiado largo (máx. 3 000 letras)");
    expect(parse({ texto: "a".repeat(3000) }).success).toBe(true);
  });

  it("CA-1 (DP-P2): el límite de 3 000 letras se cuenta con el texto ya normalizado", () => {
    // 2 999 letras y cuatro saltos finales: 3 003 sin normalizar, 2 999 normalizado.
    expect(parse({ texto: `${"a".repeat(2999)}\r\n\r\n\r\n\r\n` }).success).toBe(true);
    // 3 000 con el salto de línea, y espacios al final de cada línea: vale; con una letra más, no.
    expect(parse({ texto: `${"a".repeat(1500)}   \r\n${"b".repeat(1499)}  ` }).success).toBe(true);
    expect(parse({ texto: `${"a".repeat(1500)}   \r\n${"b".repeat(1500)}  ` }).success).toBe(false);
  });

  it("CA-1: el motivo de 301 letras se rechaza; el de 300 y el ausente valen", () => {
    const long = parse({ motivo: "a".repeat(301) });
    expect(long.success).toBe(false);
    expect(issue(long)).toBe("El motivo es demasiado largo (máx. 300 letras)");
    expect(parse({ motivo: "a".repeat(300) }).success).toBe(true);
    expect(parse({ motivo: undefined }).success).toBe(true);
  });

  it("CA-1: la descripción de la imagen de 301 letras se rechaza; la de 300 vale", () => {
    const long = parse({ imagen_svg: svg, imagen_descripcion: "a".repeat(301) });
    expect(long.success).toBe(false);
    expect(issue(long)).toBe("La descripción de la imagen es demasiado larga (máx. 300 letras)");
    expect(parse({ imagen_svg: svg, imagen_descripcion: "a".repeat(300) }).success).toBe(true);
  });

  it("CA-1: el día debe ser una fecha real con formato YYYY-MM-DD", () => {
    for (const dia of ["2026-02-30", "2026-13-01", "2026-12-32", "20/12/2026", "2026-1-5", "2026-12-20T09:00", "", "mañana"]) {
      expect(parse({ dia }).success, dia).toBe(false);
    }
    for (const dia of ["2026-12-20", "2028-02-29", "2026-01-01"]) expect(parse({ dia }).success, dia).toBe(true);
    expect(parse({ dia: "2027-02-29" }).success, "2027 no es bisiesto").toBe(false);
  });

  it("CA-1: la hora debe ser HH:MM de 00:00 a 23:59", () => {
    for (const hora of ["25:00", "9:5", "24:00", "09:60", "9h", "09:00:00", "", "0900"]) {
      expect(parse({ hora }).success, hora).toBe(false);
    }
    for (const hora of ["00:00", "08:30", "09:00", "23:59"]) expect(parse({ hora }).success, hora).toBe(true);
  });

  it("CA-1: la id, si viene, debe ser uuid", () => {
    expect(parse({ id: "123" }).success).toBe(false);
    expect(parse({ id: "" }).success).toBe(false);
    expect(parse({ id: uuid }).success).toBe(true);
  });

  it("CA-1: imagen_svg sin imagen_descripcion se rechaza y señala el campo que falta", () => {
    const result = parse({ imagen_svg: svg }) as Parsed;
    expect(result.success).toBe(false);
    expect(issue(result)).toBe("Describe la imagen (imagen_descripcion)");
    expect(result.error?.issues[0].path).toContain("imagen_descripcion");
    expect(parse({ imagen_svg: svg, imagen_descripcion: "Una cifra grande" }).success).toBe(true);
  });

  it("CA-1: imagen_descripcion sin imagen_svg se acepta (no hay imagen que describir)", () => {
    expect(parse({ imagen_descripcion: "Sobra" }).success).toBe(true);
  });

  it("CA-1: el SVG sigue las reglas de seguridad de las figuras (sin scripts ni viewBox ausente)", () => {
    const withScript = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>alert(1)</script></svg>';
    const noBox = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>';
    for (const imagen_svg of [withScript, noBox, "no es un svg"]) {
      expect(parse({ imagen_svg, imagen_descripcion: "Algo" }).success, imagen_svg.slice(0, 30)).toBe(false);
    }
  });

  it("CA-1: recorta los espacios de título y motivo", () => {
    const parsed = LinkedinPostInput.parse({ ...ok, titulo: "  Mi post  ", motivo: "  Porque sí  " });
    expect(parsed.titulo).toBe("Mi post");
    expect(parsed.motivo).toBe("Porque sí");
  });
});

describe("normalizePostText (CA-2)", () => {
  it("CA-2: \\r\\n pasa a \\n, sin espacios al final de línea, tres o más saltos pasan a dos y se recortan los extremos", () => {
    expect(normalizePostText("Hola  \r\n\r\n\r\n\r\nSegundo párrafo\t\n\nFin  ")).toBe("Hola\n\nSegundo párrafo\n\nFin");
  });

  it("CA-2: conserva los saltos dobles entre párrafos y los saltos simples", () => {
    expect(normalizePostText("Uno\n\nDos\n\nTres")).toBe("Uno\n\nDos\n\nTres");
    expect(normalizePostText("Línea 1\nLínea 2\n\nOtro")).toBe("Línea 1\nLínea 2\n\nOtro");
  });

  it("CA-2: una línea con solo espacios entre párrafos no rompe la línea en blanco", () => {
    expect(normalizePostText("Uno\n   \nDos")).toBe("Uno\n\nDos");
  });

  it("CA-2: un texto de un solo párrafo queda igual salvo los extremos", () => {
    expect(normalizePostText("Un solo párrafo, sin más.")).toBe("Un solo párrafo, sin más.");
    expect(normalizePostText("  \n Un solo párrafo.  \n\n")).toBe("Un solo párrafo.");
  });

  it("CA-2: no quita los espacios del interior de una línea y es idempotente", () => {
    const once = normalizePostText("Hola  mundo\r\n\r\n\r\nAdiós   ");
    expect(once).toBe("Hola  mundo\n\nAdiós");
    expect(normalizePostText(once)).toBe(once);
  });

  it("CA-2: no deja ningún \\r", () => {
    expect(normalizePostText("a\r\nb\r\n\r\nc")).not.toContain("\r");
  });
});

describe("postDayError (CA-3)", () => {
  const today = "2026-12-14";

  it("CA-3: ayer da «El día ya pasó: elige hoy o uno posterior»", () => {
    expect(postDayError("2026-12-13", today)).toBe("El día ya pasó: elige hoy o uno posterior");
    expect(postDayError("2025-01-01", today)).toBe("El día ya pasó: elige hoy o uno posterior");
  });

  it("CA-3: hoy y mañana dan null", () => {
    expect(postDayError("2026-12-14", today)).toBeNull();
    expect(postDayError("2026-12-15", today)).toBeNull();
    expect(postDayError("2027-06-01", today)).toBeNull();
  });

  it("CA-3: compara fechas, no letras: el cambio de mes y de año", () => {
    expect(postDayError("2026-12-31", "2027-01-01")).toBe("El día ya pasó: elige hoy o uno posterior");
    expect(postDayError("2027-01-01", "2026-12-31")).toBeNull();
    expect(postDayError("2026-09-30", "2026-10-01")).toBe("El día ya pasó: elige hoy o uno posterior");
  });
});

describe("postWhenLabel (CA-3)", () => {
  it("CA-3: día con la inicial en mayúscula y la hora sin cero delante: «Mar 15 dic · 8:30»", () => {
    expect(postWhenLabel("2026-12-15", "08:30")).toBe("Mar 15 dic · 8:30");
  });

  it("CA-3: una hora de dos cifras se queda como está", () => {
    expect(postWhenLabel("2026-12-15", "14:30")).toBe("Mar 15 dic · 14:30");
  });

  it("CA-3: acepta la hora con segundos, como la devuelve la base de datos", () => {
    expect(postWhenLabel("2026-12-15", "14:30:00")).toBe("Mar 15 dic · 14:30");
    expect(postWhenLabel("2026-12-15", "08:30:00")).toBe("Mar 15 dic · 8:30");
  });
});
