import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl, linkedinKeys } from "@/features/contenido/linkedin-api";
import { CALLBACK_PATH, publicOrigin, STATE_COOKIE, stateCookie } from "@/features/contenido/linkedin-connect";
import { requireUser } from "@/lib/supabase/server";

/** «Conectar LinkedIn» (spec 023): manda a LinkedIn a pedir el permiso. Sin sesión, a /login. */
export async function GET(request: NextRequest) {
  const { userId } = await requireUser();
  const origin = publicOrigin(request);
  const keys = linkedinKeys();
  if (!keys) return NextResponse.redirect(`${origin}/ajustes?linkedin=sin-configurar`);

  const state = randomBytes(16).toString("hex");
  const response = NextResponse.redirect(authorizeUrl(keys.id, origin + CALLBACK_PATH, state));
  response.cookies.set(STATE_COOKIE, stateCookie(state, userId), {
    httpOnly: true,
    secure: origin.startsWith("https://"),
    sameSite: "lax",
    path: "/api/linkedin",
    maxAge: 600,
  });
  return response;
}
