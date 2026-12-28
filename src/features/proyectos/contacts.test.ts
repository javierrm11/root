import { describe, expect, it } from "vitest";
import { CONTACT_KINDS, keysOf } from "@/lib/constants";
import { ContactsInput } from "./contacts-input";
import { CONTACT_STAGES, auditPrompt, callsThisWeek, contactKind, nextStage, sortContacts, validStage } from "./contacts";

describe("contactos (spec 022)", () => {
  it("cada tipo empieza en «por llamar» y no repite fases", () => {
    for (const kind of keysOf(CONTACT_KINDS)) {
      const keys = CONTACT_STAGES[kind].map((s) => s.key);
      expect(keys[0]).toBe("por_llamar");
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("una fase de otro tipo vuelve a «por llamar»", () => {
    expect(validStage("venta", "auditoria")).toBe("auditoria");
    expect(validStage("trabajo", "auditoria")).toBe("por_llamar");
    expect(contactKind("trabajo")).toBe("trabajo");
    expect(contactKind("otra")).toBe("venta");
  });

  it("la fase siguiente salta «volver a llamar» y «no»", () => {
    expect(nextStage({ kind: "venta", stage: "volver" })?.key).toBe("reunion");
    expect(nextStage({ kind: "venta", stage: "reunion" })?.key).toBe("auditoria");
    expect(nextStage({ kind: "venta", stage: "cliente" })).toBeNull();
    expect(nextStage({ kind: "venta", stage: "no" })).toBeNull();
  });

  it("cuenta las llamadas de lunes a hoy de los contactos dados", () => {
    const calls = [
      { contact_id: "a", day: "2027-01-03" }, // domingo anterior
      { contact_id: "a", day: "2027-01-04" },
      { contact_id: "a", day: "2027-01-07" },
      { contact_id: "b", day: "2027-01-07" },
    ];
    expect(callsThisWeek(calls, [{ id: "a" }], "2027-01-07")).toBe(2);
  });

  it("ordena por próxima llamada y deja los descartados al final", () => {
    const sorted = sortContacts([
      { name: "Sin fecha", stage: "por_llamar", next_call: null },
      { name: "No", stage: "no", next_call: "2027-01-01" },
      { name: "Jueves", stage: "volver", next_call: "2027-01-07" },
    ]);
    expect(sorted.map((c) => c.name)).toEqual(["Jueves", "Sin fecha", "No"]);
  });

  it("Claude no manda webs que no sean http ni listas vacías", () => {
    expect(ContactsInput.safeParse([{ nombre: "Sol", web: "https://sol.es" }]).success).toBe(true);
    expect(ContactsInput.safeParse([{ nombre: "Sol", web: "javascript:alert(1)" }]).success).toBe(false);
    expect(ContactsInput.safeParse([]).success).toBe(false);
  });

  it("la auditoría lleva las notas y pide no inventar", () => {
    const prompt = auditPrompt({ id: "abc", name: "Barbería Sol", web: null, notes: "Cogen citas por WhatsApp" });
    expect(prompt).toContain("Barbería Sol");
    expect(prompt).toContain("Cogen citas por WhatsApp");
    expect(prompt).toContain("No inventes");
    expect(prompt).toContain("guardar_contactos");
    expect(prompt).toContain("abc");
  });
});
