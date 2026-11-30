/**
 * Heng session embedded document field limits.
 * Schema maxlength and write-side clip must share these constants to avoid save failures after clip.
 */

/** ask_user prompt text */
export const HENG_QUESTION_ID_MAX = 64;
export const HENG_QUESTION_PROMPT_MAX = 200;
export const HENG_QUESTION_HINT_MAX = 280;

/** ask_user options (full English short sentences need much wider limits than old 40/80) */
export const HENG_OPTION_ID_MAX = 64;
export const HENG_OPTION_LABEL_MAX = 120;
export const HENG_OPTION_DETAIL_MAX = 280;

/** Activity cards etc. (aligned with schema; central constants) */
export const HENG_ACTIVITY_ID_MAX = 80;
export const HENG_ACTIVITY_TOOL_MAX = 40;
export const HENG_ACTIVITY_QUERY_MAX = 300;
export const HENG_ACTIVITY_SUMMARY_MAX = 1500;
export const HENG_ACTIVITY_ENTITY_ID_MAX = 80;
export const HENG_ACTIVITY_ENTITY_LABEL_MAX = 120;
export const HENG_ACTIVITY_ENTITY_KIND_MAX = 40;
export const HENG_ACTIVITY_URL_MAX = 2048;
export const HENG_ACTIVITY_LINK_TITLE_MAX = 1000;
