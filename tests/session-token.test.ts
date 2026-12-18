import { describe, expect, it } from "vitest";
import { decodeJwt } from "jose";
import {
  SESSION_IDLE_SECONDS,
  SESSION_MAX_SECONDS,
  renewSessionToken,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth/session-token";

const user = { id: "u1", sessionVersion: 3 };

describe("Jeton de session : déconnexion après 1 heure sans utilisation", () => {
  it("expire 1 heure après la dernière utilisation et garde l'heure de connexion", async () => {
    expect(SESSION_IDLE_SECONDS).toBe(3600);
    const now = 1_800_000_000;
    const token = await signSessionToken(user, { now });
    const p = decodeJwt(token);
    expect(p.exp! - p.iat!).toBe(3600);
    expect(p.at).toBe(now);
    expect(await verifySessionToken(token, now + 3599)).toMatchObject({ sub: "u1", sv: 3, at: now });
    expect(await verifySessionToken(token, now + 3601)).toBeNull();
  });

  it("prolonge la session à chaque utilisation, sans changer l'heure de connexion", async () => {
    const login = 1_800_000_000;
    const token = await signSessionToken(user, { now: login });
    // Utilisé 10 minutes plus tard : nouveau jeton valable 1 heure à partir de maintenant
    const renewed = await renewSessionToken(token, login + 600);
    expect(renewed).not.toBeNull();
    const p = decodeJwt(renewed!);
    expect(p.exp).toBe(login + 600 + 3600);
    expect(p.at).toBe(login);
    expect(p.sv).toBe(3);
    // Utilisé moins d'une minute après : inutile de renouveler
    expect(await renewSessionToken(token, login + 30)).toBeNull();
  });

  it("ne prolonge plus après 12 heures de connexion, ni un jeton expiré", async () => {
    expect(SESSION_MAX_SECONDS).toBe(12 * 3600);
    const login = 1_800_000_000;
    const lateToken = await signSessionToken(user, { now: login, loginAt: login - 12 * 3600 + 100 });
    const renewed = await renewSessionToken(lateToken, login + 60);
    // Le jeton prolongé ne dépasse pas la limite des 12 heures
    expect(decodeJwt(renewed!).exp).toBe(login + 100);
    const expired = await signSessionToken(user, { now: login });
    expect(await renewSessionToken(expired, login + 3601)).toBeNull();
    expect(await verifySessionToken("pas-un-jeton")).toBeNull();
  });
});
