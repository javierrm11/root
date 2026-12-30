import { publishDue } from "@/features/contenido/linkedin-publish";
import { runScheduler } from "@/features/contenido/social-cron";

export const maxDuration = 60;

/** Programador de LinkedIn (spec 023); lo llama supabase/manual/linkedin_cron.sql. */
export const GET = (request: Request) => runScheduler(request, "linkedin_posts", publishDue);
