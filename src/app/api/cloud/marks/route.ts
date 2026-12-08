import { NextRequest, NextResponse } from "next/server";
import { ApiAuthError, requireApiAuth } from "../../../../lib/server-auth";
import { deleteMarkSchema, upsertMarkSchema } from "../../../../lib/cloud-schemas";
import {
  MAX_DELETE_PAYLOAD_BYTES,
  MAX_MARK_PAYLOAD_BYTES,
  readBoundedJson,
} from "../../../../lib/api-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiAuth(req);
    const bodyResult = await readBoundedJson(req, MAX_MARK_PAYLOAD_BYTES);
    if (!bodyResult.ok) {
      return NextResponse.json(
        { error: bodyResult.error },
        { status: bodyResult.status },
      );
    }
    const parsed = upsertMarkSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid mark payload" },
        { status: 400 },
      );
    }

    const { upsertUserAnnotation, upsertUserBookmark } = await import(
      "../../../../db/library"
    );
    const mark = parsed.data;
    if (mark.kind === "bookmark") {
      const saved = await upsertUserBookmark(user.uid, {
        id: mark.id,
        bookId: mark.bookId,
        chunkIndex: mark.chunkIndex,
        label: mark.label,
        note: mark.note,
        createdAt: mark.createdAt,
      });
      if (!saved) {
        return NextResponse.json({ error: "Book not found" }, { status: 404 });
      }
      return NextResponse.json({ mark: saved }, { status: 200 });
    }

    const saved = await upsertUserAnnotation(user.uid, {
      id: mark.id,
      bookId: mark.bookId,
      chunkIndex: mark.chunkIndex,
      startOffset: mark.startOffset,
      endOffset: mark.endOffset,
      text: mark.text,
      note: mark.note,
      color: mark.color,
      createdAt: mark.createdAt,
    });
    if (!saved) {
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }
    return NextResponse.json({ mark: saved }, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof Error && err.message === "FORBIDDEN_MARK_ACCESS") {
      return NextResponse.json(
        { error: "You do not have permission to modify this mark" },
        { status: 403 },
      );
    }
    return NextResponse.json(
      { error: "Unable to save mark" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireApiAuth(req);
    const bodyResult = await readBoundedJson(req, MAX_DELETE_PAYLOAD_BYTES);
    if (!bodyResult.ok) {
      return NextResponse.json(
        { error: bodyResult.error },
        { status: bodyResult.status },
      );
    }
    const parsed = deleteMarkSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid delete request" },
        { status: 400 },
      );
    }

    const { deleteUserAnnotation, deleteUserBookmark } = await import(
      "../../../../db/library"
    );
    if (parsed.data.kind === "bookmark") {
      await deleteUserBookmark(user.uid, parsed.data.id);
    } else {
      await deleteUserAnnotation(user.uid, parsed.data.id);
    }
    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to delete mark" },
      { status: 500 },
    );
  }
}
