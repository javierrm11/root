import Link from "next/link";
import { screenCache } from "@/lib/cache";
import { formatMoney } from "@/lib/format";
import { getOutstanding } from "../queries";

/** Aviso de lo pendiente de cobro en la cabecera de Empresa. */
export async function PendingChip() {
  "use cache: private";
  screenCache();
  const outstanding = await getOutstanding();
  if (!outstanding) return null;
  return (
    <Link href="/empresa/finanzas" className="chip tone-work h-9 text-[13px]">
      {formatMoney(outstanding)} por cobrar
    </Link>
  );
}
