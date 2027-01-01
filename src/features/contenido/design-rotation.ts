// Alternar diseños entre publicaciones (specs 028 y 029): cada imagen guarda su diseño y sus colores (`look`) en el nombre
// del archivo, y con eso se sabe qué llevan los posts de alrededor. Lo usan LinkedIn e Instagram. Puro (sin servidor).

/** Cuántos posts tienen que pasar, antes y después, para repetir diseño. */
const APART = 2;

export type DesignPost = { id: string; publish_date: string; publish_time: string; image_path: string | null };
export type Slot = { id: string | null; day: string; time: string };

/** `legacy`: el diseño de las imágenes cuyo nombre no lo dice. */
export function rotation<D extends string>(designs: readonly D[], looks: number, legacy: D | null = null) {
  const FILE = new RegExp(`/(${designs.join("|")})-(\\d)-[^/]+\\.jpg$`);

  /** `mapa-1-<uuid>.jpg` */
  const designFileName = (design: D, look: number, uuid: string) => `${design}-${look}-${uuid}.jpg`;

  /** El diseño y los colores de una imagen; null si no tiene o si es anterior a los diseños. */
  function designOf(path: string | null): { design: D; look: number } | null {
    const found = path ? FILE.exec(path) : null;
    if (found) return { design: found[1] as D, look: Number(found[2]) };
    return path && legacy ? { design: legacy, look: 0 } : null;
  }

  /** Los demás posts, los de antes (del más cercano al más lejano) y los de después. */
  function around(posts: DesignPost[], slot: Slot) {
    const at = (day: string, time: string) => `${day} ${time.slice(0, 5)}`;
    const mine = at(slot.day, slot.time);
    const others = posts
      .filter((p) => p.id !== slot.id)
      .map((p) => ({ at: at(p.publish_date, p.publish_time), image: designOf(p.image_path) }))
      .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    return { before: others.filter((p) => p.at <= mine).reverse(), after: others.filter((p) => p.at > mine) };
  }

  /** Diseños que no llevan ni los `apart` posts de antes ni los de después. */
  function freeDesigns(posts: DesignPost[], slot: Slot, apart = APART): D[] {
    const { before, after } = around(posts, slot);
    const near = [...before.slice(0, apart), ...after.slice(0, apart)].map((p) => p.image?.design);
    return designs.filter((design) => !near.includes(design));
  }

  /** Los colores que tocan: los siguientes a los del último post con ese diseño, sin repetir los del próximo si se puede. */
  function nextLook(posts: DesignPost[], slot: Slot, design: D): number {
    const { before, after } = around(posts, slot);
    const look = (list: typeof before) => list.find((p) => p.image?.design === design)?.image?.look;
    const [previous, next] = [look(before), look(after)];
    const first = previous === undefined ? 0 : (previous + 1) % looks;
    return first === next ? (Array.from({ length: looks }, (_, l) => l).find((l) => l !== previous && l !== next) ?? first) : first;
  }

  /** El diseño que toca: de los libres, el que hace más que no sale; si no queda ninguno, al menos distinto de los de al lado. */
  function nextDesign(posts: DesignPost[], slot: Slot): D {
    const { before } = around(posts, slot);
    const age = (design: D) => {
      const at = before.findIndex((p) => p.image?.design === design);
      return at < 0 ? Infinity : at;
    };
    const free = [freeDesigns(posts, slot), freeDesigns(posts, slot, 1), [...designs]].find((list) => list.length)!;
    return free.reduce((best, design) => (age(design) > age(best) ? design : best));
  }

  return { designFileName, designOf, freeDesigns, nextLook, nextDesign };
}
