import "server-only";
import { must, requireUser } from "@/lib/supabase/server";
import type { ClaudeRequest } from "@/lib/types";

/** Peticiones usadas, las más recientes primero (para los formularios de «Pedir a Claude»). */
export async function getClaudeRequests() {
  const { supabase } = await requireUser();
  return supabase.from("claude_requests").select("*").order("used_at", { ascending: false }).then(must<ClaudeRequest[]>);
}
