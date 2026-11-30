import type { Model, Types } from 'mongoose';
import type { UserDocument } from './schemas/user.schema';

/** 同一用户写 lastSeenAt 的最小间隔，避免热路径每次请求都打 Mongo */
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
 * 节流更新 lastSeenAt；不 await，不抬 updatedAt。
 * force=true 时跳过节流（登录成功立刻打点）。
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
      /* 活跃打点失败不影响鉴权 */
    });
}
