# Autres recettes, rubriques modifiables et reçus antérieurs — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** encaisser et inscrire au bilan les recettes hors élèves, rendre les rubriques élèves extensibles, et établir sur demande un vrai reçu pour un versement antérieur à l'application.

**Architecture:** table `OtherIncome` (construite comme `Expense`, avec reçu figé en `snapshotData`), valeur `AUTRE` d'`AnnexRubric` + listes JSON dans `AppSetting`, reçus antérieurs = `Receipt` rattachés aux paiements `REPRISE_EXCEL` avec une série `A-AAAA-NNNN`. Fonctions pures testées sans base ; fonctions de domaine testées sur la base de test.

**Tech Stack:** Next.js 16 App Router (params/searchParams sont des Promise), React 19, Prisma 6, PostgreSQL, zod 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-autres-recettes-recus-anterieurs-design.md`

## Global Constraints

- Aucun secret ni donnée réelle d'élève dans le dépôt (dépôt public).
- Schéma : ajouts seulement ; SQL appliqué à Neon à la main après une branche de sauvegarde ; le build Vercel ne pousse pas le schéma.
- Le bilan imprimé reste identique les jours sans autre recette ni autre prestation.
- Série officielle `AAAAMMNNNN` (fonction `nextOfficialReceiptNumber`) pour les autres recettes ; série `A-AAAA-NNNN` pour les reçus antérieurs (clé `ReceiptSequence` = `A` + année).
- Textes de l'interface en français ; montants en F CFA entiers positifs.
- Rubriques par défaut des autres recettes : « Location des locaux », « Dons et subventions », « Ventes diverses », « Autres recettes ».

## Review Focus

1. Paiement de reprise annulé par erreur → refusé (« Un paiement repris de la fiche Excel ne s'annule pas. ») — test Task 5.
2. Deux clics sur « Établir le reçu » pour le même versement → un seul reçu, le second appel renvoie le même — test Task 5.
3. Recette en chèque → comptée dans G et dans le résumé des chèques, pas dans les espèces — test Task 2.
4. Recette annulée → hors du bilan — test Task 2.
5. Rubrique `AUTRE` sans libellé, ou libellé absent de la liste des Paramètres → refusée — test Task 4.

---

### Task 1: Schéma et listes de rubriques

**Files:** Modify `prisma/schema.prisma`, `src/lib/domain/settings.ts`, `src/lib/domain/constants.ts`; Create `src/lib/domain/rubric-lists.ts`; Test `tests/rubric-lists.test.ts`.

**Interfaces — Produces:**
- `enum AnnexRubric { … AUTRE }` ; `ANNEX_RUBRIC_LABELS.AUTRE = "AUTRES PRESTATIONS"`.
- `model OtherIncome` : `id, incomeDate DateTime, rubric String, payerName String, designation String, amount Int, paymentMethod PaymentMethod, externalRef String?, chequeBank String?, chequeIssuer String?, observations String?, receiptNumber String @unique, verificationToken String @unique, snapshotData Json, status PaymentStatus @default(VALIDE), createdById String?, cancelledAt DateTime?, cancelledById String?, cancelReason String?, createdAt DateTime @default(now())`, relations `User` nommées `OtherIncomeCreatedBy` / `OtherIncomeCancelledBy`, `@@index([incomeDate])`.
- `rubric-lists.ts` (pur) : `DEFAULT_OTHER_INCOME_RUBRICS: string[]`, `normalizeRubricList(list: unknown): string[]` (trim, espaces multiples réduits, vides retirés, doublons insensibles à la casse retirés, ≤ 60 caractères, ≤ 30 éléments ; sinon `RubricListError`), `parseRubricList(raw: string | null | undefined, fallback: string[]): string[]`.
- `settings.ts` : `getRubricLists(db?): Promise<{ otherIncomeRubrics: string[]; customAnnexRubrics: string[] }>`, `updateRubricLists(patch: Partial<…>)` (clés `AppSetting` : `otherIncomeRubrics`, `customAnnexRubrics`).

- [ ] Tests : `normalizeRubricList(["  Location  des locaux ", "location des locaux", ""])` → `["Location des locaux"]` ; un élément de 61 caractères lève `RubricListError` ; `parseRubricList("pas du json", D)` → `D` ; `getRubricLists()` sans réglage → `{ otherIncomeRubrics: DEFAULT_OTHER_INCOME_RUBRICS, customAnnexRubrics: [] }` ; après `updateRubricLists({ customAnnexRubrics: ["Fournitures"] })` → `["Fournitures"]` (puis remettre `[]`).
- [ ] Voir échouer, implémenter, `npx prisma db push` sur la base de test (global-setup le fait), voir passer, commit.

### Task 2: Bilan du jour — autres recettes et autres prestations

**Files:** Modify `src/lib/domain/bilan.ts`, `src/components/print/bilan-sheet.tsx`, `src/lib/excel/export-bilan.ts`; Test `tests/bilan-other-income.test.ts`.

**Interfaces — Consumes:** `OtherIncome`, `AnnexRubric.AUTRE`. **Produces:** `DailyBilan` gagne `autresPrestations: number`, `autresRecettes: number`, `autresRecettesParRubrique: { rubrique: string; montant: number }[]` (ordre de première apparition). `totalAnnexes` inclut `autresPrestations` ; `totalRecettes` inclut `autresRecettes`. Les recettes non-espèces s'ajoutent à `orange`/`wave`/`virement`/`cheques` ; un chèque ajoute une ligne `chequeRows` avec `profit = payerName` ; chaque recette ajoute une ligne `lines` `{ nom: payerName majuscules, classe: "", designation: "RUBRIQUE – DESIGNATION" majuscules, mois: "", montant }`.

- [ ] Tests (année de test neuve, comme `bilan.test.ts`) : recette 150 000 « Location des locaux » en espèces + recette 20 000 « Dons et subventions » en chèque + recette 5 000 annulée + annexe `AUTRE` « Fournitures » 3 000 → `autresRecettes === 170000`, `autresRecettesParRubrique` = `[{Location des locaux,150000},{Dons et subventions,20000}]`, `autresPrestations === 3000`, `cheques === 20000`, `chequeRows` contient le payeur, `especes === totalRecettes − totalDepenses − nonEspeces`, `lines.length` inclut les 2 recettes valides.
- [ ] Bilan imprimé : rangée « AUTRES PRESTATIONS » dans C si > 0 ; section « AUTRES RECETTES » (une rangée par rubrique, total « TOTAL AUTRES RECETTES (H) ») et libellé « TOTAL RECETTES (A+B+C+D+H) = (E) » seulement si `autresRecettes > 0`. Vérifier par capture que la page 1 tient sur une A4.
- [ ] Commit.

### Task 3: Autres recettes — domaine, API, pages, reçu

**Files:** Create `src/lib/domain/other-income.ts`, `src/app/api/other-incomes/route.ts`, `src/app/api/other-incomes/[id]/cancel/route.ts`, `src/app/(dashboard)/autres-recettes/page.tsx`, `src/app/(dashboard)/autres-recettes/[id]/page.tsx`, `src/components/other-income/other-income-client.tsx`; Modify `src/lib/receipts/types.ts`, `src/components/print/receipt-sheet.tsx`, `src/components/app-shell.tsx`; Test `tests/other-income.test.ts`.

**Interfaces — Produces:**
- `ReceiptSnapshotData.payer?: { name: string; rubric: string }` (présent ⇒ bloc identité « Reçu de » / « Rubrique », `student` vide).
- `createOtherIncome(tx, input: { incomeDate: Date; rubric: string; payerName: string; designation: string; amount: number; paymentMethod: Exclude<PaymentMethod,"REPRISE_EXCEL">; externalRef?; chequeBank?; chequeIssuer?; observations?; userId: string; userName: string; schoolYearLabel: string }) → OtherIncome` : rubrique doit appartenir à `getRubricLists(tx).otherIncomeRubrics` ; numéro `nextOfficialReceiptNumber(tx, incomeDate)` ; snapshot `receiptType: "AUTRE"`, `otherLines: [{ designation, amount }]` ; journal `OTHER_INCOME_CREATED`.
- `cancelOtherIncome(tx, id, userId, reason)` : motif ≥ 3, refuse double annulation ; journal `OTHER_INCOME_CANCELLED`.
- Menu « Autres recettes » `/autres-recettes` après « Dépenses ».

- [ ] Tests : création → numéro `AAAAMM` + 4 chiffres, snapshot `payer.name` = payeur ; rubrique inconnue → `AccountingError` ; montant 0 → erreur ; annulation → `status ANNULE` ; seconde annulation → erreur.
- [ ] Page jour (comme Dépenses) : liste (n° reçu, rubrique, reçu de, désignation, mode, montant, Imprimer, Annuler) + formulaire ; après enregistrement, ouverture du reçu `/autres-recettes/[id]?imprimer=1`.
- [ ] Capture du reçu A4 ; commit.

### Task 4: Rubriques élèves modifiables

**Files:** Modify `src/lib/domain/accounting.ts`, `src/app/api/payments/route.ts`, `src/app/(dashboard)/caisse/page.tsx`, `src/components/caisse-client.tsx`, `src/app/api/settings/route.ts`, `src/components/accounts/settings-form.tsx`, `src/app/(dashboard)/parametres/page.tsx`; Test `tests/annex-custom.test.ts`.

**Interfaces:** ligne annexe `{ rubric: "AUTRE", label: string }` ; la caisse envoie la clé `AUTRE:<libellé>` côté client et la convertit avant l'envoi. `recordPaymentWithSeparatedReceipts` refuse `AUTRE` dont le libellé n'est pas dans `customAnnexRubrics` (« Rubrique inconnue : … »).

- [ ] Tests : `AUTRE` + libellé de la liste → ligne enregistrée avec ce libellé ; libellé absent → erreur ; `AUTRE` sans libellé → erreur.
- [ ] Paramètres : deux éditeurs de liste (une rubrique par ligne) « Autres recettes » et « Autres paiements des élèves » ; `PUT /api/settings` accepte `otherIncomeRubrics` et `customAnnexRubrics` (tableaux de chaînes). Commit.

### Task 5: Reçus antérieurs

**Files:** Create `src/lib/domain/retro-receipts.ts`, `src/app/api/receipts/retro/route.ts`, `src/components/students/retro-receipt-button.tsx`; Modify `src/lib/domain/accounting.ts` (garde d'annulation), `src/app/(dashboard)/eleves/[id]/page.tsx`, `src/components/print/receipt-sheet.tsx`, `src/lib/receipts/types.ts`, `src/app/(dashboard)/recus/[id]/page.tsx`; Test `tests/retro-receipts.test.ts`.

**Interfaces — Produces:**
- `ReceiptSnapshotData.retro?: { establishedOnText: string; paymentDateText: string; paperReceiptRef?: string }`.
- Pur : `groupRetroEvents(allocs: { day: string; receiptType: "SCOLARITE" | "TRANSPORT"; amount: number; label: string; paymentId: string }[]) → RetroEvent[]` où `RetroEvent = { day; receiptType; total; labels: string[]; paymentId }`, trié par jour puis type.
- `listRetroEvents(enrollmentId) → (RetroEvent & { receiptId?: string; receiptNumber?: string })[]`.
- `establishRetroReceipt(tx, { enrollmentId, day, receiptType, userName }) → Receipt` : verrou `pg_advisory_xact_lock(hashtext(enrollmentId))` ; renvoie le reçu existant (même élève, `issuedAt` = jour 12:00 UTC, numéro commençant par `A-`, même type) ; sinon `nextRetroReceiptNumber(tx, year)` → `A-2026-0001` ; snapshot de situation au jour (allocations de paiements VALIDE dont `effectiveDate` ≤ fin du jour ; « payé ce jour » = allocations de reprise du jour) ; mode « Paiement enregistré sur la fiche de l'école » ; `paperReceiptRef` = `legacyReceiptRaw` si le jour = date de `legacyDatesRaw` ; journal `RETRO_RECEIPT_CREATED`.
- `cancelPaymentAndReceipts` refuse `REPRISE_EXCEL`.

- [ ] Tests : `groupRetroEvents` regroupe deux allocations du même jour et sépare un transport ; `establishRetroReceipt` donne `A-AAAA-0001` puis le même reçu au second appel ; situation au jour : un mois payé après ce jour n'apparaît pas ; annulation d'un paiement de reprise → erreur.
- [ ] Fiche élève : section « Paiements antérieurs à l'application » (date, prestations, montant, bouton « Établir le reçu » / lien « Reçu A-… ») ; page reçu : pas de bouton d'annulation ni de « Même paiement » pour une reprise. Capture du reçu. Commit.

### Task 6: Listes, vérification, tableau de bord

**Files:** Modify `src/app/(dashboard)/recus/page.tsx`, `src/app/verifier/[token]/page.tsx`, `src/app/(dashboard)/page.tsx`, `src/lib/domain/situation.ts`.

- [ ] Reçus : date = `issuedAt` (filtre jour aussi) ; type « Autre recette » ; les recettes (OtherIncome) fusionnées à la liste (tri `issuedAt`/n° décroissants, pagination sur la fusion), lien vers `/autres-recettes/[id]`.
- [ ] Vérification : `Receipt` sinon `OtherIncome` ; date = `issuedAt` / `incomeDate`.
- [ ] Tableau de bord : total encaissé du mois + autres recettes du mois. Situation : date du reçu = `issuedAt`.
- [ ] tsc, eslint, vitest, build ; commit.

### Task 7: Mise en production

- [ ] Branche Neon de sauvegarde ; SQL produit par `prisma migrate diff --from-schema-datamodel <ancien> --to-schema-datamodel prisma/schema.prisma --script`, relu, appliqué à `caisse`.
- [ ] Push, déploiement Vercel production, vérification READY, pages publiques et journaux d'exécution.
