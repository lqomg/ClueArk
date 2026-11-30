import type { Model, Types } from 'mongoose';
import type { UserDocument } from './schemas/user.schema';

/** Min interval between lastSeenAt writes per user (hot path) */
export const USER_LAST_SEEN_THROTTLE_MS = 15 * 60 * 1000;

export function shouldTouchLastSeen(
  lastSeenAt: Date | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!lastSeenAt) return true;
  const t = lastSeenAt instanceof Date ? lastSeenAt.getTime() : new Date(lastSeenAt).getTime();
  if (!Number.isFinite(t)) return true;
  return nowMs - t >= USER_LAST_SEEN_THROTTLE_MS;
}

/**
 * Throttled lastSeenAt update; no await, no updatedAt bump.
 * force=true skips throttle (immediate dot on login success).
 */
export function touchUserLastSeen(
  userModel: Model<UserDocument>,
  userId: string | Types.ObjectId,
  opts?: { force?: boolean; lastSeenAt?: Date | null },
): void {
  const force = opts?.force === true;
  if (!force && !shouldTouchLastSeen(opts?.lastSeenAt ?? null)) return;

  const now = new Date();
  const throttleBefore = new Date(now.getTime() - USER_LAST_SEEN_THROTTLE_MS);
  const filter = force
    ? { _id: userId }
    : {
        _id: userId,
        $or: [
          { lastSeenAt: { $exists: false } },
          { lastSeenAt: null },
          { lastSeenAt: { $lte: throttleBefore } },
        ],
      };

  void userModel
    .updateOne(filter, { $set: { lastSeenAt: now } }, { timestamps: false })
    .exec()
    .catch(() => {
      /* Last-seen write failure must not break auth */
    });
}
