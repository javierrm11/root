import { publishDue } from "@/features/contenido/instagram-publish";
import { runScheduler } from "@/features/contenido/social-cron";

// Instagram prepara cada imagen antes de publicar: un carrusel puede tardar casi un minuto.
export const maxDuration = 300;

/** Programador de Instagram (spec 026); lo llama supabase/manual/instagram_cron.sql. */
export const GET = (request: Request) => runScheduler(request, "instagram_posts", publishDue);
