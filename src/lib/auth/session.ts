import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE_NAME = "dakaredu_session";
export const SESSION_DURATION_SECONDS = 60 * 60 * 8; // 8 heures

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  mustChangePassword: boolean;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET est manquant ou trop court (>= 16 caractères requis).");
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(user: { id: string; sessionVersion: number }): Promise<string> {
  return new SignJWT({ sv: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getSecretKey());
}

/**
 * Vérifie le jeton puis relit le compte en base : un compte désactivé, ou dont le mot de passe
 * a changé (version de session différente), est déconnecté immédiatement.
 */
export async function resolveSessionFromToken(token: string): Promise<SessionUser | null> {
  let sub: string;
  let sv: number;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.sub !== "string" || typeof payload.sv !== "number") return null;
    sub = payload.sub;
    sv = payload.sv;
  } catch {
    return null;
  }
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

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  };
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}
