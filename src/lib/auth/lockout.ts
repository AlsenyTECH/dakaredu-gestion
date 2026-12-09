export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_DURATION_MS = 15 * 60 * 1000;

/** Vrai tant que la date de déverrouillage n'est pas atteinte. */
export function isLocked(lockedUntil: Date | null, now: Date): boolean {
  return lockedUntil !== null && lockedUntil.getTime() > now.getTime();
}

/**
 * Nouvel état du compte après un mot de passe erroné : au 5e échec consécutif,
 * le compte est bloqué 15 minutes et le compteur repart de zéro.
 */
export function failedLoginUpdate(
  currentCount: number,
  now: Date
): { failedLoginCount: number; lockedUntil: Date | null } {
  const next = currentCount + 1;
  if (next >= MAX_FAILED_ATTEMPTS) {
    return { failedLoginCount: 0, lockedUntil: new Date(now.getTime() + LOCK_DURATION_MS) };
  }
  return { failedLoginCount: next, lockedUntil: null };
}
