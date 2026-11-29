/**
 * 衡会话嵌入文档字段上限。
 * schema maxlength 与写入侧 clip 必须共用这里的常量，避免「裁完仍超限」写库失败。
 */

/** ask_user 题干 */
export const HENG_QUESTION_ID_MAX = 64;
export const HENG_QUESTION_PROMPT_MAX = 200;
export const HENG_QUESTION_HINT_MAX = 280;

/** ask_user 选项（英文完整短句需要比旧 40/80 宽得多） */
export const HENG_OPTION_ID_MAX = 64;
export const HENG_OPTION_LABEL_MAX = 120;
export const HENG_OPTION_DETAIL_MAX = 280;

/** 活动卡等（与既有 schema 对齐，集中引用） */
export const HENG_ACTIVITY_ID_MAX = 80;
export const HENG_ACTIVITY_TOOL_MAX = 40;
export const HENG_ACTIVITY_QUERY_MAX = 300;
export const HENG_ACTIVITY_SUMMARY_MAX = 1500;
export const HENG_ACTIVITY_ENTITY_ID_MAX = 80;
export const HENG_ACTIVITY_ENTITY_LABEL_MAX = 120;
export const HENG_ACTIVITY_ENTITY_KIND_MAX = 40;
export const HENG_ACTIVITY_URL_MAX = 2048;
export const HENG_ACTIVITY_LINK_TITLE_MAX = 1000;
