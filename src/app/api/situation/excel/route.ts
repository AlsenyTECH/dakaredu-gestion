import { requireSessionUser } from "@/lib/auth/session";
import { todayISO } from "@/lib/domain/dates";
import { handleApiError } from "@/lib/domain/queries";
import { resolveSituation } from "@/lib/domain/situation";
import {
  generateUnpaidWorkbook,
  situationFileName,
  situationWorkbookBuffer,
  unpaidFileName,
} from "@/lib/excel/export-situation";
import { getUnpaidReport } from "@/lib/domain/unpaid";

function xlsx(buf: Buffer | ArrayBuffer, name: string) {
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(req: Request) {
  try {
    await requireSessionUser();
    const q = new URL(req.url).searchParams;
    const today = todayISO();
    if (q.get("portee") === "impayes") {
      const asked = q.get("date") ?? "";
      const day = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : today;
      const report = await getUnpaidReport({ day, classRoomId: q.get("classe") || null });
      const oneClass = Boolean(q.get("classe")) && report.classes.length === 1;
      const wb = await generateUnpaidWorkbook(report, oneClass);
      const subject = oneClass ? `Classe ${report.classes[0].className}` : "ECOLE";
      return xlsx(await wb.xlsx.writeBuffer(), unpaidFileName(subject, day));
    }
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
