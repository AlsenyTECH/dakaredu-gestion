import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, renewSessionToken, sessionCookieOptions } from "@/lib/auth/session-token";

/**
 * Session glissante : chaque utilisation de l'application prolonge la session d'1 heure.
 * Sans utilisation pendant 1 heure, le jeton expire et il faut se reconnecter.
 * (La vérification du compte en base reste faite par chaque page et chaque route API.)
 */
export async function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const renewed = await renewSessionToken(token);
    if (renewed) response.cookies.set(SESSION_COOKIE_NAME, renewed, sessionCookieOptions());
  }
  return response;
}

export const config = {
  matcher: [
    // Ni les fichiers statiques, ni la vérification publique des reçus, ni les routes qui posent
    // elles-mêmes le cookie (connexion, déconnexion, changement de mot de passe).
    "/((?!_next/static|_next/image|favicon.ico|logo-|verifier|api/auth/login|api/auth/logout|api/auth/password).*)",
  ],
};
