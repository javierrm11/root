import { describe, expect, it } from "vitest";
import { coverFields, list, oneOf, optInt, optNumber, optText, text, uploadedFile } from "./form";

const fd = (entries: Record<string, string | File>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
};

describe("lectores de FormData (CA-31)", () => {
  const data = fd({
    name: "  Álgebra  ",
    empty: "",
    file: new File(["x"], "a.txt"),
    n: "3,6",
    bad: "abc",
    hours: "2,5",
    level: "experto",
    tags: "Next.js, , Stripe ,",
    glyph: "ABCDEFG",
  });

  it("text recorta y devuelve vacío si falta o es un archivo", () => {
    expect(text(data, "name")).toBe("Álgebra");
    expect(text(data, "missing")).toBe("");
    expect(text(data, "file")).toBe("");
  });

  it("optText, optInt y optNumber", () => {
    expect(optText(data, "empty")).toBeNull();
    expect(optInt(data, "n")).toBe(4);
    expect(optInt(data, "bad")).toBeNull();
    expect(optNumber(data, "hours")).toBe(2.5);
  });

  it("oneOf y list", () => {
    expect(oneOf(data, "level", ["bajo", "alto"] as const, "bajo")).toBe("bajo");
    expect(list(data, "tags")).toEqual(["Next.js", "Stripe"]);
  });

  it("coverFields recorta el símbolo y usa valores por defecto", () => {
    expect(coverFields(data)).toEqual({ tone: "study", pattern: "dots", glyph: "ABCD" });
  });
});

describe("uploadedFile (CA-32)", () => {
  const read = (file_path: string) => uploadedFile(fd({ file_path }), "u1");

  it("acepta una ruta dentro de la carpeta del usuario", () => {
    expect(read("u1/subjects/s/a.pdf")).toEqual({ path: "u1/subjects/s/a.pdf", name: "a.pdf", size: 0, mime: null });
  });

  it.each(["u2/a.pdf", "u1abc/a.pdf", "", "u1/../u2/a.pdf", "u1/..\\u2\\a.pdf"])("rechaza %j", (path) => {
    expect(read(path)).toBeNull();
  });
});
