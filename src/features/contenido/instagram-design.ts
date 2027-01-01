// Los diseños de los carruseles de Instagram, que se alternan (spec 029). Los elige root, no Claude. Puro (sin servidor).
import { rotation, type DesignPost } from "./design-rotation";

export const INSTAGRAM_DESIGNS = ["movil", "revista", "cartel", "chat"] as const;
export type InstagramDesign = (typeof INSTAGRAM_DESIGNS)[number];

/** Juegos de colores de cada diseño. */
export const INSTAGRAM_LOOKS = 2;

// Los posts de antes de la spec 029 son todos «movil».
const { designFileName, designOf, freeDesigns, nextDesign, nextLook } = rotation(INSTAGRAM_DESIGNS, INSTAGRAM_LOOKS, "movil");
export { designFileName, designOf };

type Post = Omit<DesignPost, "image_path"> & { image_paths: string[] };
type Slot = Parameters<typeof nextDesign>[1];
const withCover = (posts: Post[]): DesignPost[] => posts.map((p) => ({ ...p, image_path: p.image_paths[0] ?? null }));

/** El diseño y los colores de un carrusel. Al redibujarlo conserva los suyos, salvo que los lleve otro post cercano. */
export function pickDesign(all: Post[], slot: Slot): { design: InstagramDesign; look: number } {
  const posts = withCover(all);
  const own = designOf(posts.find((p) => p.id === slot.id)?.image_path ?? null);
  if (own && freeDesigns(posts, slot).includes(own.design)) return own;
  const design = nextDesign(posts, slot);
  return { design, look: nextLook(posts, slot, design) };
}

/** Si el post ha quedado junto a otro con su mismo diseño (al cambiarlo de día). */
export function clashes(all: Post[], slot: Slot): boolean {
  const posts = withCover(all);
  const own = designOf(posts.find((p) => p.id === slot.id)?.image_path ?? null);
  return own !== null && !freeDesigns(posts, slot, 1).includes(own.design);
}
