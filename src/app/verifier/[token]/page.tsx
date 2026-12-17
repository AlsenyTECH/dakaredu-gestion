import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { formatAmountPlain, formatDateFR } from "@/lib/domain/formatters";

export const metadata: Metadata = { title: "Vérification d'un reçu" };
export const dynamic = "force-dynamic";

/** Page publique (QR code du reçu) : elle ne montre que le numéro, le montant, la date et l'état. */
export default async function VerifyReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = /^[A-Za-z0-9_-]{10,64}$/.test(token);
  // Reçu d'un élève (dont les reçus antérieurs), sinon reçu d'une recette hors élèves.
  const studentReceipt = valid
    ? await prisma.receipt.findUnique({
        where: { verificationToken: token },
        select: { receiptNumber: true, amount: true, status: true, issuedAt: true },
      })
    : null;
  const incomeReceipt =
    valid && !studentReceipt
      ? await prisma.otherIncome.findUnique({
          where: { verificationToken: token },
          select: { receiptNumber: true, amount: true, status: true, incomeDate: true },
        })
      : null;
  const receipt = studentReceipt
    ? { ...studentReceipt, date: studentReceipt.issuedAt, active: studentReceipt.status === "ACTIF" }
    : incomeReceipt
      ? { ...incomeReceipt, date: incomeReceipt.incomeDate, active: incomeReceipt.status === "VALIDE" }
      : null;

  return (
    <main className="auth-form" style={{ minHeight: "100vh" }}>
      <div className="panel panel-pad" style={{ width: "min(30rem, 100%)" }}>
        <img src="/logo-dakaredu.jpg" alt="Complexe académique DakarEDU" style={{ width: "11rem", height: "auto", background: "#fff" }} />
        <h1 className="h2" style={{ marginTop: "1.25rem" }}>
          Vérification d&apos;un reçu
        </h1>
        {!receipt ? (
          <p className="notice notice-danger" style={{ marginTop: "1rem" }}>
            Ce reçu n&apos;existe pas dans la comptabilité de l&apos;école. Adressez-vous au secrétariat.
          </p>
        ) : (
          <>
            <p className={`notice ${receipt.active ? "notice-ok" : "notice-danger"}`} style={{ marginTop: "1rem" }}>
              {receipt.active
                ? "Reçu authentique, enregistré dans la comptabilité de l'école."
                : "Ce reçu a été annulé par la comptabilité."}
            </p>
            <dl className="stack" style={{ marginTop: "1rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <dt className="muted">Numéro</dt>
                <dd className="num strong" style={{ margin: 0 }}>{receipt.receiptNumber}</dd>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <dt className="muted">Date du paiement</dt>
                <dd className="num" style={{ margin: 0 }}>{formatDateFR(receipt.date)}</dd>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <dt className="muted">Montant</dt>
                <dd className="num strong" style={{ margin: 0 }}>{formatAmountPlain(receipt.amount)} F CFA</dd>
              </div>
            </dl>
          </>
        )}
      </div>
    </main>
  );
}
