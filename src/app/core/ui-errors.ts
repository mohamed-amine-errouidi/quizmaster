const translatedErrors = new Set([
  'supabaseUnavailable', 'profileUnavailable', 'signupConfigError', 'recoveryMissing',
  'invalid_credentials', 'email_not_confirmed', 'weak_password', 'over_email_send_rate_limit',
  'over_request_rate_limit', 'invalid_quiz', 'invalid_dates', 'exam_locked', 'exam_unavailable',
  'exam_not_started', 'invalid_answer', 'fullscreenUnavailable', 'invalidImport'
]);

export function errorKey(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    for (const key of ['code', 'message'] as const) {
      const value = (error as Partial<Record<typeof key, unknown>>)[key];
      if (typeof value === 'string' && translatedErrors.has(value)) return value;
    }
    if ('code' in error && error.code === '23514') return 'invalidSettings';
  }
  return 'requestFailed';
}
