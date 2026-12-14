import { cn } from "@/lib/cn";
import type { Tone } from "@/lib/constants";
import { matchBand, type MatchBand } from "../logic";

/** Tono de cada tramo del encaje: verde desde 75, ámbar de 50 a 74 y rojo por debajo. */
const BAND_TONE: Record<MatchBand, Tone> = { alto: "gym", medio: "work", bajo: "content" };

export const bandTone = (score: number): Tone => BAND_TONE[matchBand(score)];

/** El encaje en %, con el tono de su tramo (en la lista de ofertas y en la ficha). */
export function MatchScore({ score, large, className }: { score: number; large?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "tinted inline-block rounded-[10px] font-mono font-extrabold whitespace-nowrap",
        large ? "rounded-[14px] px-3.5 py-1.5 text-[28px] leading-tight" : "px-2.5 py-1 text-[15px]",
        `tone-${bandTone(score)}`,
        className,
      )}
    >
      {score} %
    </span>
  );
}
