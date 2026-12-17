import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { todayISO } from "@/lib/domain/dates";
import { ANNEX_RUBRIC_LABELS } from "@/lib/domain/constants";
import { getRubricLists } from "@/lib/domain/settings";
import { getUniformPrices } from "@/lib/domain/uniform";
import { CaisseClient, type CaisseStudent } from "@/components/caisse-client";

export const metadata: Metadata = { title: "Encaisser" };
export const dynamic = "force-dynamic";

const SHORT_LABEL: Record<string, string> = {
  FRAIS_GEN: "Frais généraux",
  VACANCES: "Cours de vacances",
};

function shortPeriodLabel(category: string, periodCode: string, periodLabel: string) {
  if (SHORT_LABEL[periodCode]) return SHORT_LABEL[periodCode];
  // « Scolarité Octobre 2026 » / « TRANSPORT OCTOBRE 2026 » → « Octobre 2026 »
  const raw = periodLabel.replace(/^(Scolarité|TRANSPORT)\s+/i, "");
  return category === "TRANSPORT"
    ? raw.charAt(0) + raw.slice(1).toLowerCase()
    : raw;
}

export default async function CaissePage({
  searchParams,
}: {
  searchParams: Promise<{ eleve?: string }>;
}) {
  const schoolYear = await getActiveSchoolYear();
  const params = await searchParams;

  const enrollments = await prisma.enrollment.findMany({
    where: { schoolYearId: schoolYear.id, status: "ACTIF" },
    select: {
      id: true,
      orderNumber: true,
      transportZone: true,
      student: { select: { firstName: true, lastName: true, birthDate: true, birthPlace: true } },
      classRoom: { select: { name: true } },
      annexLines: {
        where: { rubric: "UNIFORME", payment: { status: "VALIDE" } },
        orderBy: { payment: { paymentDate: "asc" } },
        select: {
          label: true,
          payment: {
            select: {
              paymentDate: true,
              receipts: { where: { receiptType: "AUTRE" }, select: { receiptNumber: true, enrollmentId: true } },
            },
          },
        },
      },
      feeSchedules: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          category: true,
          periodCode: true,
          periodLabel: true,
          expectedAmount: true,
          paidAmount: true,
          status: true,
        },
      },
    },
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
  });

  const students: CaisseStudent[] = enrollments.map((e) => ({
    id: e.id,
    firstName: e.student.firstName,
    lastName: e.student.lastName,
    className: e.classRoom.name,
    orderNumber: e.orderNumber,
    birthDate: e.student.birthDate ? e.student.birthDate.toISOString().slice(0, 10) : null,
    hasTransport: e.transportZone !== "AUCUN",
    uniformHistory: e.annexLines.map((l) => ({
      label: l.label.replace(/^UNIFORME\s*[–-]?\s*/, "") || "Uniforme",
      date: l.payment.paymentDate.toISOString().slice(0, 10),
      receiptNumber: l.payment.receipts.find((r) => r.enrollmentId === e.id)?.receiptNumber ?? null,
    })),
    schedules: e.feeSchedules.map((s) => ({
      id: s.id,
      category: s.category,
      periodCode: s.periodCode,
      label: shortPeriodLabel(s.category, s.periodCode, s.periodLabel),
      expected: s.expectedAmount,
      paid: s.paidAmount,
      status: s.status,
    })),
  }));

  // L'uniforme a son propre bloc (articles au tarif) : il ne se saisit plus en montant libre.
  const { customAnnexRubrics } = await getRubricLists();
  const rubrics = [
    ...Object.entries(ANNEX_RUBRIC_LABELS)
      .filter(([key]) => key !== "UNIFORME" && key !== "AUTRE")
      .map(([key, label]) => ({ key, label })),
    // Rubriques ajoutées dans Paramètres
    ...customAnnexRubrics.map((name) => ({ key: `AUTRE:${name}`, label: name.toUpperCase() })),
  ];
  const uniformPrices = await getUniformPrices();

  return (
    <CaisseClient
      students={students}
      rubrics={rubrics}
      uniformPrices={uniformPrices}
      today={todayISO()}
      initialStudentId={params.eleve ?? null}
    />
  );
}
