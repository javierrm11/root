// Alternar los diseños de LinkedIn (spec 028): qué diseños quedan libres y qué colores tocan.
import { describe, expect, it } from "vitest";
import { designFileName, designOf, DESIGNS, freeDesigns, nextLook, type Design, type DesignPost } from "./linkedin-design";

const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
const post = (day: number, design: Design | null, look = 0): DesignPost => ({
  id: `p${day}`,
  publish_date: `2027-01-${String(day).padStart(2, "0")}`,
  publish_time: "09:00:00",
  image_path: design ? `u/linkedin/${designFileName(design, look, uuid)}` : `u/linkedin/${uuid}.jpg`,
});
const slot = (day: number, id: string | null = null) => ({ id, day: `2027-01-${String(day).padStart(2, "0")}`, time: "09:00" });

describe("alternar diseños", () => {
  it("el diseño y los colores salen del nombre del archivo; las imágenes antiguas no llevan", () => {
    expect(designOf(post(1, "mapa", 2).image_path)).toEqual({ design: "mapa", look: 2 });
    expect(designOf(`u/linkedin/${uuid}.jpg`)).toBeNull();
    expect(designOf(null)).toBeNull();
  });

  it("no valen los de los dos posts de antes ni los de los dos de después, en el orden que lleguen", () => {
    const posts = [post(8, "mapa"), post(2, "esquema"), post(7, "editor"), post(1, "cambio"), post(3, "chats")];
    expect(freeDesigns(posts, slot(5))).toEqual(["cambio"]);
    expect(freeDesigns(posts, slot(9))).toEqual(["cambio", "esquema", "chats"]);
  });

  it("al cambiar la imagen de un post no cuenta la suya, y las antiguas no bloquean nada", () => {
    expect(freeDesigns([post(1, "cambio"), post(2, "mapa")], slot(2, "p2"))).toContain("mapa");
    expect(freeDesigns([post(1, null), post(3, null)], slot(2))).toEqual([...DESIGNS]);
  });

  it("siempre queda alguno libre, y una tanda seguida nunca repite diseño en tres posts ni colores en el mismo diseño", () => {
    const posts: DesignPost[] = [];
    for (let day = 1; day <= 30; day++) {
      const [design] = freeDesigns(posts, slot(day));
      expect(design).toBeDefined();
      const last = posts.findLast((p) => designOf(p.image_path)?.design === design);
      const look = nextLook(posts, slot(day), design);
      if (last) expect(look).not.toBe(designOf(last.image_path)!.look);
      posts.push(post(day, design, look));
    }
    const used = posts.map((p) => designOf(p.image_path)!.design);
    used.forEach((design, i) => expect(used.slice(Math.max(0, i - 2), i)).not.toContain(design));
  });

  it("entre dos posts con el mismo diseño, los colores no son ni los del anterior ni los del siguiente", () => {
    expect(nextLook([post(1, "mapa", 0), post(9, "mapa", 1)], slot(5), "mapa")).toBe(2);
    expect(nextLook([], slot(5), "mapa")).toBe(0);
  });
});
