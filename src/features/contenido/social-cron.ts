import "server-only";
import { emailsWithDuePosts, runAsOwner, runAsUser, sameSecret } from "@/lib/supabase/owner";

/**
 * Programador de una red (specs 023 y 026). Lo llama Supabase cada 5 minutos (supabase/manual/) con
 * Authorization: Bearer CRON_SECRET, y publica los posts programados cuya hora ha llegado, cada uno en su cuenta.
 */
export async function runScheduler(request: Request, table: "linkedin_posts" | "instagram_posts", publishDue: () => Promise<{ publicados: number; fallidos: number }>) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!sameSecret(token, process.env.CRON_SECRET)) return new Response("Unauthorized", { status: 401 });

  const results: Array<{ usuario: number; publicados?: number; fallidos?: number; error?: string }> = [];
  // Solo se inicia sesión como quien tiene algo pendiente. Sin SUPABASE_SECRET_KEY, solo el dueño.
  const emails = await emailsWithDuePosts(table, new Date().toISOString());
  for (const [i, email] of emails.entries()) {
    try {
      const run = () => publishDue();
      results.push({ usuario: i + 1, ...(await (email ? runAsUser(email, run) : runAsOwner(run))) });
    } catch (error) {
      results.push({ usuario: i + 1, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return Response.json({ usuarios: results });
}
