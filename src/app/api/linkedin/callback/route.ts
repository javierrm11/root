import { NextResponse, type NextRequest } from "next/server";
import { CALLBACK_PATH, completeConnection, publicOrigin, STATE_COOKIE } from "@/features/contenido/linkedin-connect";

/** La vuelta de LinkedIn (spec 023): guarda el permiso y vuelve a Ajustes con el resultado. */
export async function GET(request: NextRequest) {
  const origin = publicOrigin(request);
  const query = request.nextUrl.searchParams;
  const result = await completeConnection({
    code: query.get("code"),
    error: query.get("error"),
    state: query.get("state"),
    cookie: request.cookies.get(STATE_COOKIE)?.value,
    redirectUri: origin + CALLBACK_PATH,
  });
  const response = NextResponse.redirect(`${origin}/ajustes?linkedin=${result}`);
  response.cookies.set(STATE_COOKIE, "", { path: "/api/linkedin", maxAge: 0 });
  return response;
}
