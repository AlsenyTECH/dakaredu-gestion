import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear, handleApiError } from "@/lib/domain/queries";
import { generateDakarEduExcelWorkbook } from "@/lib/excel/export-dakaredu";

export async function GET(req: Request) {
  try {
    await requireSessionUser();
    const schoolYear = await getActiveSchoolYear();
    const kind = new URL(req.url).searchParams.get("kind") === "transport" ? "transport" : "fiche";
    const buffer = await generateDakarEduExcelWorkbook(schoolYear.id, new Date(), kind);

    const now = new Date();
    const months = ["JAN", "FEV", "MARS", "AVR", "MAI", "JUIN", "JUIL", "AOUT", "SEPT", "OCT", "NOV", "DEC"];
    const situation = `${String(now.getUTCDate()).padStart(2, "0")} ${months[now.getUTCMonth()]} ${now.getUTCFullYear()}`;
    const filename =
      kind === "fiche"
        ? `Tableau Frais d'écolage ${schoolYear.label}-SITUATION AU ${situation}.xlsx`
        : `Transport ${schoolYear.label}-SITUATION AU ${situation}.xlsx`;
    const asciiFallback = filename.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/'/g, "");

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
