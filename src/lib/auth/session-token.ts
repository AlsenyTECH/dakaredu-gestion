import { SignJWT, jwtVerify } from "jose";

/**
 * Jeton de session, sans accès à la base (utilisable dans proxy.ts).
 * - Il expire 1 heure après la dernière utilisation : chaque requête le prolonge (au plus une fois par minute).
 * - Une connexion ne dure jamais plus de 12 heures, même si l'application est utilisée sans arrêt.
 */
export const SESSION_COOKIE_NAME = "dakaredu_session";
export const SESSION_IDLE_SECONDS = 60 * 60;
export const SESSION_MAX_SECONDS = 12 * 60 * 60;
const RENEW_AFTER_SECONDS = 60;

export interface SessionClaims {
  sub: string;
  sv: number;
  /** Heure de connexion (secondes) */
  at: number;
  iat: number;
  exp: number;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET est manquant ou trop court (>= 16 caractères requis).");
  }
  return new TextEncoder().encode(secret);
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

export async function signSessionToken(
  user: { id: string; sessionVersion: number },
  opts: { now?: number; loginAt?: number } = {}
): Promise<string> {
  const now = opts.now ?? nowSeconds();
  const at = opts.loginAt ?? now;
  return new SignJWT({ sv: user.sessionVersion, at })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt(now)
    .setExpirationTime(Math.min(now + SESSION_IDLE_SECONDS, at + SESSION_MAX_SECONDS))
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string, now: number = nowSeconds()): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { currentDate: new Date(now * 1000) });
    const { sub, sv, at, iat, exp } = payload as Record<string, unknown>;
    if (typeof sub !== "string" || typeof sv !== "number" || typeof iat !== "number" || typeof exp !== "number") {
      return null;
    }
    // Jetons émis avant l'ajout de l'heure de connexion : on prend l'heure d'émission.
    return { sub, sv, at: typeof at === "number" ? at : iat, iat, exp };
  } catch {
    return null;
  }
}

/** Nouveau jeton prolongé d'1 heure, ou null s'il n'y a rien à prolonger (jeton invalide, expiré ou tout récent). */
export async function renewSessionToken(token: string, now: number = nowSeconds()): Promise<string | null> {
  const claims = await verifySessionToken(token, now);
  if (!claims || now - claims.iat < RENEW_AFTER_SECONDS) return null;
  if (claims.at + SESSION_MAX_SECONDS <= now) return null;
  return signSessionToken({ id: claims.sub, sessionVersion: claims.sv }, { now, loginAt: claims.at });
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_IDLE_SECONDS,
  };
}
