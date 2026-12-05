"use server";

import { invalid, mutate } from "@/lib/actions";
import { SAVED_LIMIT, SaveRequestInput, savedValues, type SavedKind } from "./ask";

/** Guarda una petición usada: si es igual a otra, la sube; y deja solo las últimas de su tipo. */
export async function saveRequest(kind: SavedKind, options: Record<string, string>, extra: string) {
  return mutate(async ({ supabase }) => {
    const input = SaveRequestInput.safeParse({ kind, options, extra: extra.trim() });
    if (!input.success) return invalid("Petición no válida");
    // Sin los campos que dependen del sitio (el modo del resumen): ni se guardan ni cuentan para ver si es repetida.
    const values = savedValues(input.data.kind, input.data.options);
    const { data, error } = await supabase
      .from("claude_requests")
      .select("id, options, extra")
      .eq("kind", input.data.kind)
      .order("used_at", { ascending: false });
    if (error) return { error };
    const same = data.find(
      (r) => r.extra === input.data.extra && JSON.stringify(savedValues(input.data.kind, r.options)) === JSON.stringify(values),
    );
    const used_at = new Date().toISOString();
    if (same) return supabase.from("claude_requests").update({ used_at }).eq("id", same.id);
    const old = data.slice(SAVED_LIMIT - 1).map((r) => r.id);
    if (old.length) await supabase.from("claude_requests").delete().in("id", old);
    return supabase.from("claude_requests").insert({ kind: input.data.kind, options: values, extra: input.data.extra, used_at });
  });
}
