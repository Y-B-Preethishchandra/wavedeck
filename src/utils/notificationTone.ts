export type InAppNotificationTone = 'info' | 'error';

const ERROR_PREFIX_RE =
  /^(?:could not|couldn't|failed|error:|unable to|cannot|can't|skipped unavailable|the audio player did not|loop end must|web audio equalizer is unsupported|enter a |add at least |year must |need at least |allow notifications|audio output routing)/i;

const ERROR_PHRASE_RE =
  /\b(?:failed|unsupported|not supported|permission denied|cors policy|timed out)\b/i;

/**
 * Classifies a notification string as an error or informational notice
 * when the caller only supplies a plain message string.
 */
export function inferNotificationTone(message: string): InAppNotificationTone {
  const trimmed = message.trim();
  if (!trimmed) return 'info';
  if (ERROR_PREFIX_RE.test(trimmed) || ERROR_PHRASE_RE.test(trimmed)) {
    return 'error';
  }
  return 'info';
}
