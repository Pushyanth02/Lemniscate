import { NextRequest, NextResponse } from "next/server";
import { ApiAuthError, requireApiAuth } from "../../../../../lib/server-auth";
import { patchBookSchema, safeIdSchema } from "../../../../../lib/cloud-schemas";
import {
  deleteUserBook,
  getUserBookWithChapters,
  patchUserBook,
} from "../../../../../db/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiAuth(req);
    const { id } = await context.params;
    const validId = safeIdSchema.safeParse(id);
    if (!validId.success) {
      return NextResponse.json({ error: "Invalid book id" }, { status: 400 });
    }

    const book = await getUserBookWithChapters(user.uid, validId.data);
    if (!book) {
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }
    return NextResponse.json({ book }, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to load book" },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiAuth(req);
    const { id } = await context.params;
    const validId = safeIdSchema.safeParse(id);
    if (!validId.success) {
      return NextResponse.json({ error: "Invalid book id" }, { status: 400 });
    }

    const body: unknown = await req.json().catch(() => null);
    const parsed = patchBookSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid book update payload" },
        { status: 400 },
      );
    }

    const updated = await patchUserBook(user.uid, validId.data, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }
    return NextResponse.json({ book: updated }, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to update book" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiAuth(req);
    const { id } = await context.params;
    const validId = safeIdSchema.safeParse(id);
    if (!validId.success) {
      return NextResponse.json({ error: "Invalid book id" }, { status: 400 });
    }

    await deleteUserBook(user.uid, validId.data);
    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to delete book" },
      { status: 500 },
    );
  }
}
