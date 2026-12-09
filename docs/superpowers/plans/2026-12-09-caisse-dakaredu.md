# Caisse DakarEDU — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformer l'application d'économat existante en une caisse à compte unique qui produit
automatiquement reçus, fiche Excel et bilan du jour, à l'identique des modèles de l'école.

**Architecture:** Next.js 16 (App Router, routes API), Prisma + PostgreSQL. La logique d'argent reste
dans `src/lib/domain/accounting.ts` (transactions). Nouveaux modules : `src/lib/domain/bilan.ts`
(calcul du bilan), `src/lib/excel/export-bilan.ts`. Reçus et bilan imprimables en HTML/CSS A4
(`window.print`), plus de PDF généré côté serveur.

**Tech Stack:** Next.js 16.5, React 19, Prisma 6, PostgreSQL 16, ExcelJS, zod, jose, bcryptjs, Vitest, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-12-09-caisse-dakaredu-design.md`

## Global Constraints

- Documents imprimés/exportés identiques aux modèles (reçu Word, fiche Excel Feuille1, bilan Excel Feuil1/Feuil2, bilan Word).
- Numéro de reçu `AAAAMMNNNN`, unique ; numéro de départ réglable.
- Un seul profil (comptable), accès complet ; premier compte `lom` (M. Lom), mot de passe provisoire à changer.
- Blocage après 5 échecs de connexion (15 min) ; session 8 h ; compte désactivé = déconnecté.
- Aucune suppression d'argent : annulation avec motif (paiements, dépenses).
- Interface : clair/sombre, base 17 px, un seul accent (bleu logo `#1F4E9A`), pas de dégradés ni d'icônes décoratives.

## Review Focus

- Un même mois encaissé deux fois en même temps : le second doit être refusé (mise à jour conditionnelle).
- Annulation d'un paiement après d'autres : les montants « déjà payé » des reçus suivants restent cohérents, le bilan du jour exclut l'annulé.
- Bilan d'un jour sans aucune opération : documents vides mais valides (totaux à 0).
- Élève sans date de naissance / sans classe connue : le reçu s'imprime sans « undefined ».
- Import de la fiche réelle (328 lignes, cellules « EXONERE », dates multiples) : aucune ligne perdue, total identique à la ligne FIN.

---

### Task 1: Comptes, connexion et sécurité

**Files:** Modify `prisma/schema.prisma` (User : `username` unique remplace `email`, `mustChangePassword`, `failedLoginCount`, `lockedUntil`, `sessionVersion`), `src/lib/auth/session.ts`, `src/app/api/auth/*`; Create `src/app/api/users/route.ts`, `src/app/api/users/[id]/route.ts`, `src/app/api/auth/password/route.ts`; Test `tests/auth.test.ts`.

**Produces:** `requireSessionUser(): Promise<SessionUser>` (relit l'utilisateur en base, refuse si inactif ou `sessionVersion` différente) ; `registerFailedLogin(userId)`, `isLocked(user, now)`.

- [ ] Tests : verrouillage après 5 échecs, déverrouillage après 15 min, jeton refusé après changement de `sessionVersion`.
- [ ] Implémenter, retirer tous les contrôles de rôle des routes API.
- [ ] Commit.

### Task 2: Encaissements annexes, chèques, dépenses, paramètres

**Files:** Modify `prisma/schema.prisma` (enum `AnnexRubric` : CANTINE, CAMP, UNIFORME, FASCICULES_ARRIERES, UNIFORMES_ARRIERES, BEFEM_ARRIERES, SCOLARITE_ANTERIEURE ; modèle `AnnexLine` ; `Payment.chequeBank`, `Payment.chequeIssuer` ; `ReceiptType.AUTRE` ; modèles `Expense`, `AppSetting`), `src/lib/domain/accounting.ts`; Create `src/app/api/expenses/route.ts`, `src/app/api/expenses/[id]/cancel/route.ts`; Test `tests/accounting.test.ts`.

**Produces:** `recordPaymentWithSeparatedReceipts(tx, input & { annexLines?: {rubric, label, amount}[], enrollmentId? })` ; reçu `AUTRE` pour les annexes ; mise à jour conditionnelle `paidAmount + x <= expectedAmount`.

- [ ] Tests : paiement mixte scolarité+transport+uniforme → 3 reçus (SCOLARITE, TRANSPORT, AUTRE) ; double encaissement concurrent refusé ; annulation de dépense.
- [ ] Implémenter, commit.

### Task 3: Bilan du jour

**Files:** Create `src/lib/domain/bilan.ts`, `src/lib/excel/export-bilan.ts`, `src/app/api/bilan/route.ts`, `src/app/api/bilan/excel/route.ts`; Test `tests/bilan.test.ts`.

**Produces:** `computeDailyBilan(date: Date): Promise<DailyBilan>` avec `A, B (scolarite2026, scolariteAnterieure), C (cantine, coursVacances, transport, camp, uniforme), D (fascicules, uniformes, befem), E, F (bons), orange, wave, cheques, virements, especes = E − F − (cheques+orange+wave+virements)`, `lines` (nom, classe, désignation, mois, montant) et `expenses`, `chequeRows`.

- [ ] Test : jeu du 4 décembre (scolarité 1 330 000, transport 90 000, uniforme 5 000, bons 32 500, Orange 220 000) → E = 1 425 000, espèces = 1 172 500.
- [ ] Excel « BILAN DU jj MOIS AAAA.xlsx » : Feuil1 (DATE, NOM PRENOMS, CLASSE, DESIGNATION, MOIS, MONTANT, TOTAL, RESPONSABLE/CAISSIER), Feuil2 (DEPENSES DU j/m/aaaa).
- [ ] Commit.

### Task 4: Fiche Excel et import

**Files:** Modify `src/lib/excel/export-dakaredu.ts` (Feuille1 seule), Create `src/lib/excel/export-transport.ts`; Test `tests/excel.test.ts` avec la fiche réelle copiée en `tests/fixtures/fiche-2026-12-01.xlsx`.

- [ ] Test : import de la fiche réelle → total identique à la ligne « FIN 02 DEC 10H » ; ré-export → mêmes en-têtes et totaux.
- [ ] Commit.

### Task 5: Reçus et page de vérification

**Files:** Rewrite `src/components/receipt-paper.tsx` (gabarit Word : logo, cadre année, bandeau Objet, identité, tableau, RIB, cadre « La comptabilité ») ; Delete `src/lib/receipts/generate-pdf.ts`, `src/app/api/receipts/[id]/pdf/route.ts` ; Modify `src/app/verifier/[token]/page.tsx` (numéro, montant, date, statut seulement).

- [ ] Reçu Scolarité : colonnes Prestations | Déjà payé | Payé ce jour | Dates ; Juillet affiché « Scolarité Juillet 2026 ».
- [ ] Vérifier visuellement l'impression (capture Playwright A4) contre `recu-1.png`.
- [ ] Commit.

### Task 6: Interface

**Files:** Rewrite `src/app/globals.css`, `src/components/app-shell.tsx`, pages `(dashboard)/*`, `login`; Create pages `transport`, `depenses`, `bilan`, `comptes`, `profil`.

- [ ] Thème clair/sombre mémorisé ; navigation : Tableau de bord, Caisse, Élèves, Transport, Dépenses, Reçus, Bilan du jour, Fiche Excel, Comptes.
- [ ] Captures Playwright de chaque écran, dans les deux thèmes.
- [ ] Commit.

### Task 7: Données, mise en ligne

- [ ] Seed : compte `lom`, paramètres, import de la fiche réelle.
- [ ] Base Neon (projet `dakaredu-gestion`), déploiement Netlify, test de bout en bout en ligne.
- [ ] README à jour, commit, push.
