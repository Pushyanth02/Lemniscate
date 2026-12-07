import { NextRequest, NextResponse } from "next/server";
import { ApiAuthError, requireApiAuth } from "../../../../lib/server-auth";
import { readingLogSchema } from "../../../../lib/cloud-schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiAuth(req);
    const body: unknown = await req.json().catch(() => null);
    const parsed = readingLogSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid reading log payload" },
        { status: 400 },
      );
    }

    const { upsertReadingLog } = await import("../../../../db/library");
    const saved = await upsertReadingLog(
      user.uid,
      parsed.data.dateIso,
      parsed.data.seconds,
    );
    return NextResponse.json({ log: saved }, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to save reading log" },
      { status: 500 },
    );
  }
}
