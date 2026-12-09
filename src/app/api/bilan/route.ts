import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { computeDailyBilan } from "@/lib/domain/bilan";
import { parseDayParam } from "@/lib/domain/dates";
import { handleApiError } from "@/lib/domain/queries";
import { getSettings } from "@/lib/domain/settings";

export async function GET(req: Request) {
  try {
    await requireSessionUser();
    const day = parseDayParam(new URL(req.url).searchParams.get("date"));
    return NextResponse.json({ bilan: await computeDailyBilan(day), settings: await getSettings() });
  } catch (err) {
    return handleApiError(err);
  }
}
