import { db } from "./index.ts";
import { users } from "./schema.ts";

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null,
) {
  try {
    const [row] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
        photoUrl: photoUrl ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName !== undefined ? { displayName } : {}),
          ...(photoUrl !== undefined ? { photoUrl } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    return row;
  } catch (err) {
    console.error("Cloud SQL user upsert failed:", err);
    throw new Error("Database operation failed");
  }
}
