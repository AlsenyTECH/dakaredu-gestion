import { notFound } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatCFA, formatDateFR } from "@/lib/domain/formatters";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";

export const dynamic = "force-dynamic";

export default async function VerifyReceiptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const receipt = await prisma.receipt.findUnique({
    where: { verificationToken: token },
    include: {
      enrollment: {
        include: { student: true, classRoom: true, schoolYear: true },
      },
      payment: true,
    },
  });

  if (!receipt) {
    notFound();
  }

  const snapshot = receipt.snapshotData as unknown as ReceiptSnapshotData;
  const isActive = receipt.status === "ACTIF";

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-8">
        <div className="mb-6 flex items-center justify-between border-b border-slate-200 pb-4">
          <img
            src="/logo-dakaredu.jpg"
            alt="DakarEDU"
            className="h-12 w-auto object-contain"
          />
          <span className="text-xs font-medium text-slate-500">
            Vérification Officielle
          </span>
        </div>

        <div
          className={`mb-6 flex items-start gap-3 rounded-lg border p-4 ${
            isActive
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          {isActive ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          ) : (
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          )}
          <div>
            <p className="text-sm font-semibold">
              {isActive ? "Reçu authentique et valide" : "Reçu annulé"}
            </p>
            <p className="mt-0.5 text-xs">
              {isActive
                ? "Ce reçu figure bien dans la comptabilité officielle du Complexe Académique DakarEDU."
                : `Ce reçu a été annulé en comptabilité${
                    receipt.payment.cancelReason
                      ? ` (${receipt.payment.cancelReason})`
                      : "."
                  }`}
            </p>
          </div>
        </div>

        <dl className="divide-y divide-slate-100 text-sm">
          <div className="flex justify-between py-2.5">
            <dt className="text-slate-500">Numéro de reçu</dt>
            <dd className="tabular-nums font-semibold text-slate-900">
              {receipt.receiptNumber}
            </dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-slate-500">Service</dt>
            <dd className="font-medium text-slate-900">
              {receipt.receiptType === "TRANSPORT"
                ? "Transport scolaire"
                : "Scolarité & Frais généraux"}
            </dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-slate-500">Élève</dt>
            <dd className="font-semibold text-slate-900">
              {snapshot.student.firstName} {snapshot.student.lastName}
            </dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-slate-500">Classe / Année</dt>
            <dd className="text-slate-900">
              {snapshot.student.className} · {snapshot.schoolYearLabel}
            </dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-slate-500">Date d&apos;émission</dt>
            <dd className="tabular-nums text-slate-900">
              {formatDateFR(receipt.issuedAt)}
            </dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-slate-500">Montant du reçu</dt>
            <dd className="tabular-nums font-bold text-[#134596]">
              {formatCFA(receipt.amount)}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
