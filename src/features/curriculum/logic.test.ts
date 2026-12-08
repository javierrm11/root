// Currículum (spec 013): qué se acepta al subir el CV y qué recomendaciones son de un CV anterior.
import { describe, expect, it } from "vitest";
import { fromOldResume, resumeUploadError } from "./logic";

const NOT_PDF = "El CV tiene que ser un PDF";
const CHOOSE = "Elige un archivo";
const file = (fields: Partial<{ path: string; name: string; mime: string | null }> = {}) => ({
  path: "u1/curriculum/abc.pdf",
  name: "cv.pdf",
  size: 1000,
  mime: "application/pdf" as string | null,
  ...fields,
});

describe("subir el CV (CA-2, CA-3)", () => {
  it("CA-2: acepta un PDF de la carpeta curriculum del usuario, también con la extensión en mayúsculas", () => {
    expect(resumeUploadError(file(), "u1")).toBeNull();
    expect(resumeUploadError(file({ name: "CV.PDF" }), "u1")).toBeNull();
  });

  it("CA-2 y CA-3: sin archivo o fuera de su carpeta curriculum, «Elige un archivo»", () => {
    expect(resumeUploadError(null, "u1")).toBe(CHOOSE);
    for (const path of ["u2/curriculum/abc.pdf", "u1/subjects/x.pdf", "u1/curriculum-otro/x.pdf", "u1/abc.pdf"]) {
      expect(resumeUploadError(file({ path }), "u1"), path).toBe(CHOOSE);
    }
  });

  it("CA-2: otro tipo de archivo se rechaza", () => {
    expect(resumeUploadError(file({ mime: "text/plain" }), "u1")).toBe(NOT_PDF);
    expect(resumeUploadError(file({ mime: null }), "u1")).toBe(NOT_PDF);
    expect(resumeUploadError(file({ name: "cv.docx" }), "u1")).toBe(NOT_PDF);
  });
});

describe("de un CV anterior (CA-8)", () => {
  it("CA-8: la recomendación anterior al CV actual es de un CV anterior y la posterior no", () => {
    expect(fromOldResume("2026-12-07T10:00:00Z", "2026-12-08T10:00:00Z")).toBe(true);
    expect(fromOldResume("2026-12-09T10:00:00Z", "2026-12-08T10:00:00Z")).toBe(false);
  });

  it("CA-8: compara instantes, no textos (Postgres y JavaScript escriben la zona distinto)", () => {
    // 11:30 en +02:00 son las 9:30 UTC: antes de las 10:00.
    expect(fromOldResume("2026-12-08T11:30:00+02:00", "2026-12-08T10:00:00.000Z")).toBe(true);
    expect(fromOldResume("2026-12-08T10:00:00.500000+00:00", "2026-12-08T10:00:00Z")).toBe(false);
  });

  it("CA-8: si ya no hay CV, todas son de un CV anterior", () => {
    expect(fromOldResume("2026-12-09T10:00:00Z", null)).toBe(true);
  });
});
