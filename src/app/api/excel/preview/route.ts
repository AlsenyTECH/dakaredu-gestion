import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear, handleApiError } from "@/lib/domain/queries";
import { parseDakarEduSpreadsheet } from "@/lib/excel/import-dakaredu";

export async function POST(req: Request) {
  try {
    await requireSessionUser(["ADMIN", "COMPTABLE"]);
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

    return NextResponse.json({ preview });
  } catch (err) {
    return handleApiError(err);
  }
}
