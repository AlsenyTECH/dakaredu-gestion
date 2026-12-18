import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./session-token";

export {
  SESSION_COOKIE_NAME,
  SESSION_IDLE_SECONDS,
  sessionCookieOptions,
  signSessionToken,
} from "./session-token";

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  mustChangePassword: boolean;
}

/**
 * Vérifie le jeton puis relit le compte en base : un compte désactivé, ou dont le mot de passe
 * a changé (version de session différente), est déconnecté immédiatement.
 */
export async function resolveSessionFromToken(token: string): Promise<SessionUser | null> {
  const claims = await verifySessionToken(token);
  if (!claims) return null;
  const { sub, sv } = claims;
  const user = await prisma.user.findUnique({ where: { id: sub } });
  if (!user || !user.isActive || user.sessionVersion !== sv) return null;
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    mustChangePassword: user.mustChangePassword,
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return resolveSessionFromToken(token);
}

export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthError("Authentification requise.", 401);
  return user;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}
