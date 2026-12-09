import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { SCHOOL_BANK_INFO, SCHOOL_IDENTITY } from "../domain/constants";
import { formatAmountPlain } from "../domain/formatters";
import type { ReceiptSnapshotData } from "./types";

function toWinAnsiSafe(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201a\u201b]/g, "'")
    .replace(/[\u201c\u201d\u201e]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u202f\u00a0]/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

async function loadLogoBytes(): Promise<Uint8Array | null> {
  try {
    const logoPath = path.join(process.cwd(), "public", "logo-dakaredu.jpg");
    const data = await fs.readFile(logoPath);
    return new Uint8Array(data);
  } catch {
    return null;
  }
}

function drawCellText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  size: number,
  color = rgb(0.06, 0.09, 0.16),
  align: "left" | "right" | "center" = "left",
  colWidth = 0
) {
  const safe = toWinAnsiSafe(text);
  const textWidth = font.widthOfTextAtSize(safe, size);
  let drawX = x;
  if (align === "right") {
    drawX = x + colWidth - textWidth;
  } else if (align === "center") {
    drawX = x + (colWidth - textWidth) / 2;
  }
  page.drawText(safe, { x: drawX, y, size, font, color });
}

/**
 * Génère un PDF officiel A4 fidèle aux modèles Word du Complexe Académique DakarEDU
 * (Scolarité récapitulatif Option 2 ou Reçu Transport séparé), avec QR Code d'authenticité.
 */
export async function generateReceiptPdfBytes(
  snapshot: ReceiptSnapshotData,
  options?: { isCancelled?: boolean; baseUrl?: string }
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4 portrait
  const { width, height } = page.getSize();

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await doc.embedFont(StandardFonts.HelveticaOblique);

  const navy = rgb(19 / 255, 69 / 255, 150 / 255); // #134596 DakarEDU
  const bronze = rgb(156 / 255, 132 / 255, 84 / 255); // Or/Bronze logo DakarEDU
  const ink = rgb(15 / 255, 23 / 255, 42 / 255);
  const muted = rgb(71 / 255, 85 / 255, 105 / 255);
  const border = rgb(203 / 255, 213 / 255, 225 / 255);
  const tintRow = rgb(248 / 255, 250 / 255, 252 / 255);
  const highlightBg = rgb(239 / 255, 246 / 255, 255 / 255);

  const margin = 44;
  const contentWidth = width - margin * 2;
  let y = height - 42;

  // Bande supérieure sobre
  page.drawRectangle({
    x: margin,
    y: height - 22,
    width: contentWidth,
    height: 4,
    color: navy,
  });

  // Année scolaire en haut à gauche + Logo au centre/gauche
  drawCellText(
    page,
    `Année scolaire ${snapshot.schoolYearLabel}`,
    margin,
    y,
    fontBold,
    9.5,
    muted
  );

  const logoBytes = await loadLogoBytes();
  if (logoBytes) {
    try {
      const jpgImage = await doc.embedJpg(logoBytes);
      const dims = jpgImage.scaleToFit(140, 74);
      page.drawImage(jpgImage, {
        x: (width - dims.width) / 2,
        y: y - 56,
        width: dims.width,
        height: dims.height,
      });
    } catch {
      drawCellText(page, SCHOOL_IDENTITY.name, margin, y - 28, fontBold, 14, navy, "center", contentWidth);
    }
  } else {
    drawCellText(page, SCHOOL_IDENTITY.name, margin, y - 24, fontBold, 14, navy, "center", contentWidth);
    drawCellText(page, SCHOOL_IDENTITY.slogan, margin, y - 39, fontItalic, 9.5, bronze, "center", contentWidth);
  }

  // Coordonnées discrètes en haut à droite
  drawCellText(page, "Point E, Dakar", margin, y, fontRegular, 8.5, muted, "right", contentWidth);
  drawCellText(page, SCHOOL_IDENTITY.phone, margin, y - 12, fontRegular, 8.5, muted, "right", contentWidth);

  y -= 78;

  // Ligne de séparation
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: bronze,
  });

  y -= 24;

  // Date à droite & Objet à gauche
  const objetText =
    snapshot.receiptType === "TRANSPORT"
      ? "Objet : Reçu de paiement TRANSPORT"
      : "Objet : Reçu de paiement";
  drawCellText(page, objetText, margin, y, fontBold, 12.5, navy);
  drawCellText(page, snapshot.dateHeaderText, margin, y, fontRegular, 10, ink, "right", contentWidth);

  y -= 22;

  // Numéro de reçu officiel encadré sobrement + Badge service
  page.drawRectangle({
    x: width - margin - 185,
    y: y - 8,
    width: 185,
    height: 24,
    color: tintRow,
    borderColor: border,
    borderWidth: 1,
  });
  drawCellText(
    page,
    `Reçu numéro : ${snapshot.receiptNumber}`,
    width - margin - 177,
    y,
    fontBold,
    10,
    ink
  );

  // Bloc Identité Élève
  drawCellText(page, `Prénom(s) : ${snapshot.student.firstName}`, margin, y + 2, fontBold, 10, ink);
  y -= 16;
  drawCellText(page, `Nom : ${snapshot.student.lastName}`, margin, y + 2, fontBold, 10, ink);
  y -= 16;
  drawCellText(
    page,
    `Classe : ${snapshot.student.className}    |    Matricule : ${snapshot.student.matricule}`,
    margin,
    y + 2,
    fontRegular,
    9.5,
    ink
  );
  y -= 16;
  drawCellText(
    page,
    `Date de Naissance : ${snapshot.student.birthDateText}`,
    margin,
    y + 2,
    fontRegular,
    9.5,
    ink
  );
  drawCellText(
    page,
    `Mode : ${snapshot.paymentMethodLabel}`,
    margin,
    y + 2,
    fontRegular,
    9,
    muted,
    "right",
    contentWidth
  );

  y -= 22;

  // Filigrane ANNULE si le reçu a été annulé
  if (options?.isCancelled) {
    page.drawText("ANNULE", {
      x: width / 2 - 110,
      y: height / 2 - 20,
      size: 62,
      font: fontBold,
      color: rgb(0.85, 0.15, 0.2),
      opacity: 0.2,
    });
  }

  // =========================================================================
  // TABLEAU DES PRESTATIONS
  // =========================================================================
  const rowHeight = 21;

  if (snapshot.receiptType === "SCOLARITE") {
    const col1W = contentWidth * 0.48;
    const col2W = contentWidth * 0.26;
    const col3W = contentWidth * 0.26;

    // Header
    page.drawRectangle({
      x: margin,
      y: y - rowHeight,
      width: contentWidth,
      height: rowHeight,
      color: navy,
    });
    drawCellText(page, "Prestations", margin + 8, y - 14, fontBold, 9.5, rgb(1, 1, 1));
    drawCellText(page, "Montant (FCFA)", margin, y - 14, fontBold, 9.5, rgb(1, 1, 1), "right", col1W + col2W - 10);
    drawCellText(page, "Dates", margin + col1W + col2W + 10, y - 14, fontBold, 9.5, rgb(1, 1, 1));
    y -= rowHeight;

    const rows = [...(snapshot.scolariteRows ?? [])];
    if (snapshot.vacationCourseRow && snapshot.vacationCourseRow.amount > 0) {
      rows.unshift({
        periodCode: "VACANCES",
        label: "Cours de vacances",
        cumulativePaidAmount: snapshot.vacationCourseRow.amount,
        paidTodayAmount: snapshot.vacationCourseRow.paidTodayAmount,
        dateLabel: snapshot.vacationCourseRow.dateLabel,
        isExempt: false,
      });
    }

    rows.forEach((row, index) => {
      const isPaidToday = row.paidTodayAmount > 0;
      const bg = isPaidToday ? highlightBg : index % 2 === 1 ? tintRow : rgb(1, 1, 1);

      page.drawRectangle({
        x: margin,
        y: y - rowHeight,
        width: contentWidth,
        height: rowHeight,
        color: bg,
        borderColor: border,
        borderWidth: 0.6,
      });

      const labelText = isPaidToday ? `${row.label} *` : row.label;
      drawCellText(
        page,
        labelText,
        margin + 8,
        y - 14,
        isPaidToday ? fontBold : fontRegular,
        9.2,
        ink
      );

      let amountText = "";
      if (row.isExempt && row.cumulativePaidAmount === 0) {
        amountText = "EXONERE";
      } else if (row.cumulativePaidAmount > 0) {
        amountText = formatAmountPlain(row.cumulativePaidAmount);
      }

      drawCellText(
        page,
        amountText,
        margin + col1W,
        y - 14,
        isPaidToday ? fontBold : fontRegular,
        9.2,
        ink,
        "right",
        col2W - 10
      );

      drawCellText(
        page,
        row.dateLabel || "",
        margin + col1W + col2W + 10,
        y - 14,
        isPaidToday ? fontBold : fontRegular,
        9,
        muted
      );

      y -= rowHeight;
    });

    // Ligne Versement du jour (si différent du cumul ou pour clarté absolue)
    page.drawRectangle({
      x: margin,
      y: y - rowHeight,
      width: contentWidth,
      height: rowHeight,
      color: tintRow,
      borderColor: border,
      borderWidth: 0.8,
    });
    drawCellText(page, "* Versé sur ce reçu (paiement du jour)", margin + 8, y - 14, fontBold, 9, navy);
    drawCellText(
      page,
      `${formatAmountPlain(snapshot.paidTodayAmount)} F CFA`,
      margin + col1W,
      y - 14,
      fontBold,
      9.5,
      navy,
      "right",
      col2W - 10
    );
    y -= rowHeight;

    // Ligne TOTAL CUMULÉ ANNUEL
    page.drawRectangle({
      x: margin,
      y: y - (rowHeight + 3),
      width: contentWidth,
      height: rowHeight + 3,
      color: rgb(241 / 255, 245 / 255, 249 / 255),
      borderColor: navy,
      borderWidth: 1,
    });
    drawCellText(page, "TOTAL CUMULÉ PAYÉ (ANNÉE)", margin + 8, y - 16, fontBold, 10, ink);
    drawCellText(
      page,
      `${formatAmountPlain(snapshot.cumulativeTotalAmount)} F CFA`,
      margin + col1W,
      y - 16,
      fontBold,
      10.5,
      ink,
      "right",
      col2W - 10
    );
    y -= rowHeight + 3;
  } else {
    // =========================================================================
    // MODÈLE 2 : REÇU TRANSPORT SÉPARÉ
    // =========================================================================
    const col1W = contentWidth * 0.65;
    const col2W = contentWidth * 0.35;

    page.drawRectangle({
      x: margin,
      y: y - 24,
      width: contentWidth,
      height: 24,
      color: navy,
    });
    drawCellText(page, "Désignation", margin + 8, y - 16, fontBold, 10, rgb(1, 1, 1));
    drawCellText(
      page,
      "Montant (FCFA)",
      margin + col1W,
      y - 16,
      fontBold,
      10,
      rgb(1, 1, 1),
      "right",
      col2W - 10
    );
    y -= 24;

    const lines = snapshot.transportLines ?? [];
    const displayRows = Math.max(lines.length, 3);
    for (let i = 0; i < displayRows; i++) {
      const item = lines[i];
      page.drawRectangle({
        x: margin,
        y: y - 24,
        width: contentWidth,
        height: 24,
        color: i % 2 === 1 ? tintRow : rgb(1, 1, 1),
        borderColor: border,
        borderWidth: 0.7,
      });
      if (item) {
        drawCellText(page, item.designation, margin + 8, y - 16, fontBold, 10, ink);
        drawCellText(
          page,
          formatAmountPlain(item.amount),
          margin + col1W,
          y - 16,
          fontBold,
          10,
          ink,
          "right",
          col2W - 10
        );
      }
      y -= 24;
    }

    page.drawRectangle({
      x: margin,
      y: y - 26,
      width: contentWidth,
      height: 26,
      color: rgb(241 / 255, 245 / 255, 249 / 255),
      borderColor: navy,
      borderWidth: 1,
    });
    drawCellText(page, "TOTAL", margin + 8, y - 17, fontBold, 10.5, ink);
    drawCellText(
      page,
      `${formatAmountPlain(snapshot.paidTodayAmount)} F CFA`,
      margin + col1W,
      y - 17,
      fontBold,
      11,
      ink,
      "right",
      col2W - 10
    );
    y -= 26;
  }

  // =========================================================================
  // PIED DE PAGE : RÉFÉRENCES BANCAIRES BOA + QR CODE + CACHET COMPTABILITÉ
  // =========================================================================
  y -= 24;
  drawCellText(page, "Références bancaires :", margin, y, fontBold, 9.5, ink);
  y -= 8;

  const bankCols = [
    { label: "Code banque", val: SCHOOL_BANK_INFO.codeBanque, w: contentWidth * 0.16 },
    { label: "Code agence", val: SCHOOL_BANK_INFO.codeAgence, w: contentWidth * 0.24 },
    { label: "Numéro compte", val: SCHOOL_BANK_INFO.numeroCompte, w: contentWidth * 0.18 },
    { label: "Clé RIB", val: SCHOOL_BANK_INFO.cleRib, w: contentWidth * 0.12 },
    { label: "Domiciliation", val: SCHOOL_BANK_INFO.domiciliation, w: contentWidth * 0.30 },
  ];

  let bx = margin;
  for (const col of bankCols) {
    page.drawRectangle({
      x: bx,
      y: y - 18,
      width: col.w,
      height: 18,
      color: tintRow,
      borderColor: border,
      borderWidth: 0.6,
    });
    drawCellText(page, col.label, bx + 4, y - 12, fontBold, 7.8, muted);

    page.drawRectangle({
      x: bx,
      y: y - 36,
      width: col.w,
      height: 18,
      color: rgb(1, 1, 1),
      borderColor: border,
      borderWidth: 0.6,
    });
    drawCellText(page, col.val, bx + 4, y - 30, fontRegular, 8.2, ink);
    bx += col.w;
  }

  y -= 54;

  // QR Code à gauche + Signature "La comptabilité" à droite
  const baseUrl =
    options?.baseUrl || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const verifyUrl = `${baseUrl.replace(/\/$/, "")}/verifier/${snapshot.verificationToken}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    margin: 1,
    width: 140,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
  const qrBase64 = qrDataUrl.split(",")[1];
  if (qrBase64) {
    const qrImg = await doc.embedPng(Buffer.from(qrBase64, "base64"));
    page.drawImage(qrImg, {
      x: margin,
      y: y - 58,
      width: 58,
      height: 58,
    });
    drawCellText(page, "Vérification d'authenticité", margin + 66, y - 22, fontBold, 8, muted);
    drawCellText(page, `Code : ${snapshot.verificationToken}`, margin + 66, y - 34, fontRegular, 7.8, muted);
    drawCellText(page, `Émis par : ${snapshot.cashierName}`, margin + 66, y - 46, fontRegular, 7.8, muted);
  }

  drawCellText(
    page,
    "La comptabilité",
    margin,
    y - 16,
    fontBold,
    10.5,
    ink,
    "right",
    contentWidth
  );

  return doc.save();
}
