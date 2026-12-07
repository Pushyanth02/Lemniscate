import { NextRequest, NextResponse } from "next/server";
import { ApiAuthError, requireApiAuth } from "../../../../lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiAuth(req);
    const { getUserBootstrap } = await import("../../../../db/library");
    const data = await getUserBootstrap(user.uid);
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to load cloud library" },
      { status: 500 },
    );
  }
}
