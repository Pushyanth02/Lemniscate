import { NextRequest, NextResponse } from "next/server";
import { ApiAuthError, requireApiAuth } from "../../../../lib/server-auth";
import { upsertBookSchema } from "../../../../lib/cloud-schemas";
import { MAX_BOOK_PAYLOAD_BYTES, readBoundedJson } from "../../../../lib/api-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiAuth(req);
    const { listUserBooks } = await import("../../../../db/library");
    const rows = await listUserBooks(user.uid);
    return NextResponse.json({ books: rows }, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to list cloud books" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiAuth(req);
    const bodyResult = await readBoundedJson(req, MAX_BOOK_PAYLOAD_BYTES);
    if (!bodyResult.ok) {
      return NextResponse.json(
        { error: bodyResult.error },
        { status: bodyResult.status },
      );
    }
    const parsed = upsertBookSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid book payload" },
        { status: 400 },
      );
    }

    const { upsertUserBook } = await import("../../../../db/library");
    const saved = await upsertUserBook(user.uid, parsed.data);
    return NextResponse.json({ book: saved }, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof Error && err.message === "FORBIDDEN_BOOK_ACCESS") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Unable to save book to cloud" },
      { status: 500 },
    );
  }
}
