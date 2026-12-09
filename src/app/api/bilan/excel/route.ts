import { requireSessionUser } from "@/lib/auth/session";
import { computeDailyBilan } from "@/lib/domain/bilan";
import { parseDayParam } from "@/lib/domain/dates";
import { handleApiError } from "@/lib/domain/queries";
import { getSettings } from "@/lib/domain/settings";
import { bilanFileName, generateBilanWorkbook } from "@/lib/excel/export-bilan";

export async function GET(req: Request) {
  try {
    await requireSessionUser();
    const day = parseDayParam(new URL(req.url).searchParams.get("date"));
    const settings = await getSettings();
    const buf = await generateBilanWorkbook(await computeDailyBilan(day), {
      responsable: settings.bilanResponsableExcel,
      caissier: settings.bilanCaissierExcel,
    });
    const name = bilanFileName(day);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
