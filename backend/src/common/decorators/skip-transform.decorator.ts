import { SetMetadata } from '@nestjs/common';

export const SKIP_TRANSFORM_KEY = 'skipTransform';

/** Skip unified JSON envelope (raw text/html responses) */
export const SkipTransform = () => SetMetadata(SKIP_TRANSFORM_KEY, true);
