export const LLM_CALL_LOG_REQUEST_PREVIEW_MAX = 128_000;
export const LLM_CALL_LOG_RESPONSE_PREVIEW_MAX = 64_000;
export const LLM_CALL_LOG_ERROR_MAX = 8_000;

/** List omits large previews; detail endpoint loads full text */
export const LLM_CALL_LOG_LIST_EXCLUSION = {
  requestSystemPreview: 0,
  requestUserPreview: 0,
  rawResponsePreview: 0,
} as const;
