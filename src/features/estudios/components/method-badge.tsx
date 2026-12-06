import { Chip } from "@/components/ui/primitives";
import { guideMethodInfo } from "../logic";

/** De quién es el método de la guía (spec 012): chip, aviso y fuente. Las guías antiguas, sin método, no enseñan nada. */
export function MethodBadge({ method, source }: { method: string | null; source: string | null }) {
  const info = guideMethodInfo(method, source);
  if (!info) return null;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Chip tone={info.tone}>{info.label}</Chip>
      {info.note && <p className="text-[13px] text-muted">{info.note}</p>}
      {info.source && <p className="text-[13px] text-muted">{info.source}</p>}
    </div>
  );
}
