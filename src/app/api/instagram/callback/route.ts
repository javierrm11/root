import { NextResponse, type NextRequest } from "next/server";
import { completeInstagramConnection, IG_CALLBACK_PATH, IG_STATE_COOKIE } from "@/features/contenido/instagram-connect";
import { publicOrigin } from "@/features/contenido/linkedin-connect";

/** La vuelta de Instagram (spec 026): guarda el permiso y vuelve a Ajustes con el resultado. */
export async function GET(request: NextRequest) {
  const origin = publicOrigin(request);
  const query = request.nextUrl.searchParams;
  const result = await completeInstagramConnection({
    code: query.get("code"),
    error: query.get("error"),
    state: query.get("state"),
    cookie: request.cookies.get(IG_STATE_COOKIE)?.value,
    redirectUri: origin + IG_CALLBACK_PATH,
  });
  const response = NextResponse.redirect(`${origin}/ajustes?instagram=${result}`);
  response.cookies.set(IG_STATE_COOKIE, "", { path: "/api/instagram", maxAge: 0 });
  return response;
}
