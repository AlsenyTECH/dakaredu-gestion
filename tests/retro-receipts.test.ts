import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { cancelPaymentAndReceipts } from "@/lib/domain/accounting";
import { establishRetroReceipt, groupRetroEvents, listRetroEvents, searchRetroEvents } from "@/lib/domain/retro-receipts";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";
import { createTestEnrollment, getTestUser } from "./helpers/fixtures";

let enrollmentId = "";
let lastName = "";
let paymentId = "";
let userId = "";

beforeAll(async () => {
  const user = await getTestUser();
  userId = user.id;
  lastName = `RETRO${Date.now()}`;
  const { schoolYear, enrollment, find } = await createTestEnrollment({ lastName });
  enrollmentId = enrollment.id;
  await prisma.enrollment.update({
    where: { id: enrollment.id },
    data: { legacyReceiptRaw: "86262-26, 86261-26", legacyDatesRaw: "20-07-2026" },
  });
  const items = [
    { s: find("FRAIS_GENERAUX", "FRAIS_GEN"), amount: 60000, date: "2026-07-20T00:00:00Z" },
    { s: find("SCOLARITE", "2026-10"), amount: 45000, date: "2026-07-20T00:00:00Z" },
    { s: find("SCOLARITE", "2026-11"), amount: 45000, date: "2026-11-07T12:00:00Z" },
    { s: find("TRANSPORT", "2026-10"), amount: 30000, date: "2026-11-07T12:00:00Z" },
  ];
  const payment = await prisma.payment.create({
    data: {
      schoolYearId: schoolYear.id,
      totalAmount: items.reduce((t, i) => t + i.amount, 0),
      paymentMethod: "REPRISE_EXCEL",
      paymentDate: new Date("2026-07-20T00:00:00Z"),
      notes: "Import historique depuis fiche Excel",
      allocations: {
        create: items.map((i) => ({ feeScheduleId: i.s.id, amount: i.amount, effectiveDate: new Date(i.date) })),
      },
    },
  });
  paymentId = payment.id;
  for (const i of items) {
    await prisma.feeSchedule.update({
      where: { id: i.s.id },
      data: { paidAmount: i.amount, status: "SOLDE", lastPaymentDate: new Date(i.date) },
    });
  }
});

describe("Reçus antérieurs à l'application", () => {
  it("regroupe les versements par jour, la scolarité avant le transport", () => {
    const events = groupRetroEvents([
      { day: "2026-11-07", receiptType: "TRANSPORT", amount: 30000, label: "Transport Octobre 2026", paymentId: "p1" },
      { day: "2026-07-20", receiptType: "SCOLARITE", amount: 60000, label: "Frais Généraux", paymentId: "p1" },
      { day: "2026-11-07", receiptType: "SCOLARITE", amount: 45000, label: "Scolarité Novembre 2026", paymentId: "p2" },
      { day: "2026-07-20", receiptType: "SCOLARITE", amount: 45000, label: "Scolarité Octobre 2026", paymentId: "p1" },
    ]);
    expect(events).toEqual([
      { day: "2026-07-20", receiptType: "SCOLARITE", total: 105000, labels: ["Frais Généraux", "Scolarité Octobre 2026"], paymentId: "p1" },
      { day: "2026-11-07", receiptType: "SCOLARITE", total: 45000, labels: ["Scolarité Novembre 2026"], paymentId: "p2" },
      { day: "2026-11-07", receiptType: "TRANSPORT", total: 30000, labels: ["Transport Octobre 2026"], paymentId: "p1" },
    ]);
  });

  it("liste les versements repris de la fiche pour la fiche de l'élève", async () => {
    const events = await listRetroEvents(enrollmentId);
    expect(events.map((e) => [e.day, e.receiptType, e.total, e.receiptNumber ?? null])).toEqual([
      ["2026-07-20", "SCOLARITE", 105000, null],
      ["2026-11-07", "SCOLARITE", 45000, null],
      ["2026-11-07", "TRANSPORT", 30000, null],
    ]);
  });

  it("établit un reçu numéroté A-AAAA-NNNN, avec la situation au jour du versement", async () => {
    const receipt = await prisma.$transaction((tx) =>
      establishRetroReceipt(tx, { enrollmentId, day: "2026-07-20", receiptType: "SCOLARITE", userId, userName: "Caisse Test" })
    );
    expect(receipt.receiptNumber).toMatch(/^A-2026-\d{4}$/);
    expect(receipt.amount).toBe(105000);
    expect(receipt.issuedAt.toISOString()).toBe("2026-07-20T12:00:00.000Z");
    expect(receipt.paymentId).toBe(paymentId);
    const snap = receipt.snapshotData as unknown as ReceiptSnapshotData;
    const row = (code: string) => snap.scolariteRows!.find((r) => r.periodCode === code)!;
    expect(row("FRAIS_GEN")).toMatchObject({ paidTodayAmount: 60000, previouslyPaidAmount: 0, dateLabel: "20/7/2026" });
    expect(row("2026-10")).toMatchObject({ paidTodayAmount: 45000, cumulativePaidAmount: 45000 });
    expect(row("2026-11")).toMatchObject({ paidTodayAmount: 0, cumulativePaidAmount: 0, dateLabel: "" });
    expect(snap.cumulativeTotalAmount).toBe(105000);
    expect(snap.dateHeaderText).toBe("Dakar, le 20 Juillet 2026");
    expect(snap.paymentMethodLabel).toBe("Paiement enregistré sur la fiche de l'école");
    expect(snap.retro).toMatchObject({ paymentDateText: "20/07/2026", paperReceiptRef: "86262-26, 86261-26" });
    expect(snap.retro!.establishedOnText).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);

    const again = await prisma.$transaction((tx) =>
      establishRetroReceipt(tx, { enrollmentId, day: "2026-07-20", receiptType: "SCOLARITE", userId, userName: "Caisse Test" })
    );
    expect(again.id).toBe(receipt.id);
    const events = await listRetroEvents(enrollmentId);
    expect(events[0].receiptNumber).toBe(receipt.receiptNumber);
  });

  it("établit le reçu de transport du jour, sans numéro de reçu papier", async () => {
    const receipt = await prisma.$transaction((tx) =>
      establishRetroReceipt(tx, { enrollmentId, day: "2026-11-07", receiptType: "TRANSPORT", userId, userName: "Caisse Test" })
    );
    const snap = receipt.snapshotData as unknown as ReceiptSnapshotData;
    expect(snap.receiptType).toBe("TRANSPORT");
    expect(snap.transportLines).toEqual([
      { periodCode: "2026-10", designation: "TRANSPORT OCTOBRE 2026", amount: 30000, dateLabel: "7/11/2026" },
    ]);
    expect(snap.retro?.paperReceiptRef).toBeUndefined();
  });

  it("refuse un jour sans versement repris et l'annulation d'un paiement repris", async () => {
    await expect(
      prisma.$transaction((tx) =>
        establishRetroReceipt(tx, { enrollmentId, day: "2026-08-01", receiptType: "SCOLARITE", userId, userName: "X" })
      )
    ).rejects.toThrow("Aucun versement");
    await expect(
      prisma.$transaction((tx) => cancelPaymentAndReceipts(tx, paymentId, userId, "Essai d'annulation"))
    ).rejects.toThrow("ne s'annule pas");
  });

  it("retrouve les paiements antérieurs de tous les élèves dans la page Reçus, par nom et par jour", async () => {
    const byName = await searchRetroEvents({ words: [lastName.toLowerCase()] });
    expect(byName.total).toBe(3);
    expect(byName.rows.map((r) => [r.day, r.receiptType])).toEqual([
      ["2026-11-07", "SCOLARITE"],
      ["2026-11-07", "TRANSPORT"],
      ["2026-07-20", "SCOLARITE"],
    ]);
    expect(byName.rows[0]).toMatchObject({ enrollmentId, lastName, className: "5eme", total: 45000 });
    // Le reçu du 20/07 a été établi plus haut : la ligne y renvoie.
    expect(byName.rows[2].receiptNumber).toMatch(/^A-2026-\d{4}$/);
    const byDay = await searchRetroEvents({ words: [lastName], day: "2026-07-20" });
    expect(byDay.rows.map((r) => r.day)).toEqual(["2026-07-20"]);
    const paged = await searchRetroEvents({ words: [lastName], page: 2, pageSize: 2 });
    expect(paged.rows).toHaveLength(1);
    expect(paged.total).toBe(3);
  });
});
