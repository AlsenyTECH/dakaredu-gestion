import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { failedLoginUpdate, isLocked } from "@/lib/auth/lockout";
import { resolveSessionFromToken, signSessionToken } from "@/lib/auth/session";

process.env.AUTH_SECRET ||= "test-secret-0123456789abcdef";

describe("Verrouillage après échecs de connexion", () => {
  const now = new Date("2026-12-09T10:00:00Z");

  it("ne verrouille pas avant le 5e échec", () => {
    expect(failedLoginUpdate(3, now)).toEqual({ failedLoginCount: 4, lockedUntil: null });
  });

  it("verrouille 15 minutes au 5e échec et remet le compteur à zéro", () => {
    const u = failedLoginUpdate(4, now);
    expect(u.failedLoginCount).toBe(0);
    expect(u.lockedUntil?.toISOString()).toBe("2026-12-09T10:15:00.000Z");
  });

  it("est verrouillé pendant 15 minutes puis libéré", () => {
    const until = new Date("2026-12-09T10:15:00Z");
    expect(isLocked(until, new Date("2026-12-09T10:14:59Z"))).toBe(true);
    expect(isLocked(until, new Date("2026-12-09T10:15:00Z"))).toBe(false);
    expect(isLocked(null, now)).toBe(false);
  });
});

describe("Session liée au compte en base", () => {
  let userId = "";

  beforeAll(async () => {
    const u = await prisma.user.create({
      data: { username: `test-${Date.now()}`, name: "Test", passwordHash: "x" },
    });
    userId = u.id;
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: userId } });
  });

  it("accepte un jeton valide", async () => {
    const token = await signSessionToken({ id: userId, sessionVersion: 0 });
    const s = await resolveSessionFromToken(token);
    expect(s?.id).toBe(userId);
  });

  it("refuse le jeton après changement de mot de passe (version de session)", async () => {
    const token = await signSessionToken({ id: userId, sessionVersion: 0 });
    await prisma.user.update({ where: { id: userId }, data: { sessionVersion: 1 } });
    expect(await resolveSessionFromToken(token)).toBeNull();
  });

  it("refuse le jeton d'un compte désactivé", async () => {
    const token = await signSessionToken({ id: userId, sessionVersion: 1 });
    await prisma.user.update({ where: { id: userId }, data: { isActive: false } });
    expect(await resolveSessionFromToken(token)).toBeNull();
  });
});
