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

/**
 * Applies a normalized opacity [0, 1] to hex or rgb/rgba color strings so
 * notification surfaces blend naturally with the active theme palette.
 */
export function withAlpha(color: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const trimmed = color.trim();

  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      const r = Number.parseInt(hex[0] + hex[0], 16);
      const g = Number.parseInt(hex[1] + hex[1], 16);
      const b = Number.parseInt(hex[2] + hex[2], 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return `rgba(${r}, ${g}, ${b}, ${clamped})`;
      }
    }
    if (hex.length === 6) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return `rgba(${r}, ${g}, ${b}, ${clamped})`;
      }
    }
  }

  const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(trimmed);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${clamped})`;
  }

  return color;
}
