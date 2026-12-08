import { NextRequest, NextResponse } from "next/server";
import { ApiAuthError, requireApiAuth } from "../../../../lib/server-auth";
import { deleteStorySchema, upsertStorySchema } from "../../../../lib/cloud-schemas";
import {
  MAX_DELETE_PAYLOAD_BYTES,
  MAX_STORY_PAYLOAD_BYTES,
  readBoundedJson,
} from "../../../../lib/api-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiAuth(req);
    const bodyResult = await readBoundedJson(req, MAX_STORY_PAYLOAD_BYTES);
    if (!bodyResult.ok) {
      return NextResponse.json(
        { error: bodyResult.error },
        { status: bodyResult.status },
      );
    }
    const parsed = upsertStorySchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid story payload" },
        { status: 400 },
      );
    }

    const { upsertUserStory } = await import("../../../../db/library");
    const saved = await upsertUserStory(user.uid, parsed.data);
    return NextResponse.json({ story: saved }, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof Error && err.message === "FORBIDDEN_STORY_ACCESS") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Unable to save story" },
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
    const parsed = deleteStorySchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid delete request" },
        { status: 400 },
      );
    }

    const { deleteUserStory } = await import("../../../../db/library");
    await deleteUserStory(user.uid, parsed.data.id);
    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to delete story" },
      { status: 500 },
    );
  }
}
