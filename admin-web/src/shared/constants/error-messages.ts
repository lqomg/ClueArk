import i18n from '@/i18n';

const ERROR_KEYS = [
  'invalid_screen_name',
  'social_user_not_found',
  'truthsocial_lookup_failed',
  'unsupported_social_platform',
  'twidata_api_key_missing',
  'tweetapi_api_key_missing',
  'truthsocial_only_trump',
  'x_user_protected',
  'truthsocial_request_failed',
  'account_id_required',
  'x_resolve_failed',
  'cannot_impersonate_admin',
  'cannot_impersonate_inactive',
  'impersonation_code_invalid',
  'impersonation_session_action_blocked',
  'image_too_large',
  'invalid_image_type',
  'file_required',
  'object_storage_not_configured',
  'object_storage_unavailable',
  'invalid_cover_image_url',
] as const;

export function localizeErrorMessage(msg: string): string {
  if ((ERROR_KEYS as readonly string[]).includes(msg)) {
    return i18n.t(`errors.${msg}`);
  }
  return msg;
}
