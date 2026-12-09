import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear, handleApiError } from "@/lib/domain/queries";
import {
  commitDakarEduImport,
  parseDakarEduSpreadsheet,
} from "@/lib/excel/import-dakaredu";

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const schoolYear = await getActiveSchoolYear();

    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Veuillez sélectionner un fichier Excel (.xlsx) ou CSV (.csv)." },
        { status: 400 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const preview = await parseDakarEduSpreadsheet(
      Buffer.from(arrayBuf),
      file.name,
      schoolYear.startYear
    );

    const result = await commitDakarEduImport(preview, {
      schoolYearId: schoolYear.id,
      importedByUserId: user.id,
      // Import incrémental uniquement : un élève déjà présent n'est jamais remplacé.
      replaceExistingEnrollments: false,
    });

    return NextResponse.json({
      ok: true,
      ...result,
      duplicateReceiptWarnings: preview.duplicateReceiptWarnings,
      warningsCount: preview.warningsCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
