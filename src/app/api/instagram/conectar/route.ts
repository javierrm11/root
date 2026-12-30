import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { instagramAuthorizeUrl, instagramKeys } from "@/features/contenido/instagram-api";
import { IG_CALLBACK_PATH, IG_STATE_COOKIE } from "@/features/contenido/instagram-connect";
import { publicOrigin, stateCookie } from "@/features/contenido/linkedin-connect";
import { requireUser } from "@/lib/supabase/server";

/** «Conectar Instagram» (spec 026): manda a Instagram a pedir el permiso. Sin sesión, a /login. */
export async function GET(request: NextRequest) {
  const { userId } = await requireUser();
  const origin = publicOrigin(request);
  const keys = instagramKeys();
  if (!keys) return NextResponse.redirect(`${origin}/ajustes?instagram=sin-configurar`);

  const state = randomBytes(16).toString("hex");
  const response = NextResponse.redirect(instagramAuthorizeUrl(keys, origin + IG_CALLBACK_PATH, state));
  response.cookies.set(IG_STATE_COOKIE, stateCookie(state, userId), {
    httpOnly: true,
    secure: origin.startsWith("https://"),
    sameSite: "lax",
    path: "/api/instagram",
    maxAge: 600,
  });
  return response;
}
