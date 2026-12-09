import { requireSessionUser } from "@/lib/auth/session";
import { todayISO } from "@/lib/domain/dates";
import { handleApiError } from "@/lib/domain/queries";
import { resolveSituation } from "@/lib/domain/situation";
import { situationFileName, situationWorkbookBuffer } from "@/lib/excel/export-situation";

export async function GET(req: Request) {
  try {
    await requireSessionUser();
    const q = new URL(req.url).searchParams;
    const today = todayISO();
    const resolved = await resolveSituation(
      { portee: q.get("portee"), classe: q.get("classe"), eleve: q.get("eleve") },
      today
    );
    if (!resolved) {
      return Response.json({ error: "Choisissez un élève ou une classe." }, { status: 400 });
    }
    const buf = await situationWorkbookBuffer({ ...resolved, today });
    const name = situationFileName(resolved.subject, today);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name.normalize("NFD").replace(/[̀-ͯ]/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
