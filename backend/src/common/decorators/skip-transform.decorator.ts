import { SetMetadata } from '@nestjs/common';

export const SKIP_TRANSFORM_KEY = 'skipTransform';

/** 跳过统一 JSON 信封（用于返回 text/html 等原始响应） */
export const SkipTransform = () => SetMetadata(SKIP_TRANSFORM_KEY, true);
