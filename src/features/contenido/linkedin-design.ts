// Alternar los diseños de LinkedIn (spec 028): cada imagen guarda su diseño y su aspecto (los colores) en el nombre del
// archivo, y con eso se sabe qué llevan los posts de alrededor. Puro (sin servidor).

export const DESIGNS = ["cambio", "esquema", "chats", "editor", "mapa"] as const;
export type Design = (typeof DESIGNS)[number];

/** Juegos de colores de cada diseño: el mismo diseño no repite colores dos veces seguidas. */
export const LOOKS = 3;
/** Cuántos posts tienen que pasar, antes y después, para repetir diseño. Con 5 diseños siempre queda uno libre. */
const APART = 2;

export type DesignPost = { id: string; publish_date: string; publish_time: string; image_path: string | null };
type Slot = { id: string | null; day: string; time: string };

const FILE = new RegExp(`/(${DESIGNS.join("|")})-(\\d)-[^/]+\\.jpg$`);

/** `mapa-1-<uuid>.jpg` */
export const designFileName = (design: Design, look: number, uuid: string) => `${design}-${look}-${uuid}.jpg`;

/** El diseño y los colores de una imagen; null si no tiene o si es de la plantilla anterior. */
export function designOf(path: string | null): { design: Design; look: number } | null {
  const found = path ? FILE.exec(path) : null;
  return found ? { design: found[1] as Design, look: Number(found[2]) } : null;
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

/** Diseños que no llevan ni los dos posts de antes ni los dos de después. */
export function freeDesigns(posts: DesignPost[], slot: Slot): Design[] {
  const { before, after } = around(posts, slot);
  const near = [...before.slice(0, APART), ...after.slice(0, APART)].map((p) => p.image?.design);
  return DESIGNS.filter((design) => !near.includes(design));
}

/** Los colores que tocan: los siguientes a los del último post con ese diseño, sin repetir los del próximo. */
export function nextLook(posts: DesignPost[], slot: Slot, design: Design): number {
  const { before, after } = around(posts, slot);
  const look = (list: typeof before) => list.find((p) => p.image?.design === design)?.image?.look;
  const [previous, next] = [look(before), look(after)];
  const first = previous === undefined ? 0 : (previous + 1) % LOOKS;
  return first === next ? [0, 1, 2].find((l) => l !== previous && l !== next)! : first;
}
