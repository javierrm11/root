import { describe, expect, it } from "vitest";
import { MENU } from "./nav-config";

describe("menú (specs 013 y 016)", () => {
  // Spec 018 (§7): la pista pasa de «Tu CV y las ofertas» a «Tu CV, ofertas y empresas».
  it("CA-9 (spec 016) y spec 018: «Empleo» sale en el menú, lleva a /empleo y dice «Tu CV, ofertas y empresas»", () => {
    expect(MENU.filter((item) => item.href === "/empleo")).toEqual([expect.objectContaining({ label: "Empleo", hint: "Tu CV, ofertas y empresas" })]);
  });

  it("CA-9 (spec 016): ya no hay ninguna entrada que lleve a /curriculum ni se llame «Currículum»", () => {
    expect(MENU.filter((item) => item.href === "/curriculum")).toEqual([]);
    expect(MENU.filter((item) => item.label === "Currículum")).toEqual([]);
  });

  it("CA-9 (spec 016): «Empleo» conserva el icono del CV y no repite entradas", () => {
    expect(MENU.find((item) => item.href === "/empleo")?.icon).toBe("cv");
    const hrefs = MENU.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
