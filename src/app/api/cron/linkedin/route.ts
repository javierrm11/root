import { publishDue } from "@/features/contenido/linkedin-publish";
import { emailsWithDueLinkedinPosts, runAsOwner, runAsUser, sameSecret } from "@/lib/supabase/owner";

export const maxDuration = 60;

/**
 * Programador de LinkedIn (spec 023). Lo llama Supabase cada 5 minutos (supabase/manual/linkedin_cron.sql) con
 * Authorization: Bearer CRON_SECRET, y publica los posts programados cuya hora ha llegado, cada uno en su cuenta.
 */
export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!sameSecret(token, process.env.CRON_SECRET)) return new Response("Unauthorized", { status: 401 });

  const results: Array<{ usuario: number; publicados?: number; fallidos?: number; error?: string }> = [];
  // Solo se inicia sesión como quien tiene algo pendiente. Sin SUPABASE_SECRET_KEY, solo el dueño.
  const emails = await emailsWithDueLinkedinPosts(new Date().toISOString());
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
