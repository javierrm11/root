import { describe, expect, it } from "vitest";
import { MENU } from "./nav-config";

describe("menú (spec 013)", () => {
  it("CA-1: «Currículum» sale en el menú y lleva a /curriculum", () => {
    expect(MENU.filter((item) => item.href === "/curriculum")).toEqual([
      expect.objectContaining({ label: "Currículum", hint: "Tu CV y cómo mejorarlo" }),
    ]);
  });
});
