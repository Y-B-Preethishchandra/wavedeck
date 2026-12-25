export const MUSIC_AI_BACKGROUND_TASK = 'soundroom-ai-analysis';

export async function registerMusicAiBackgroundTask() {
  // On web, foreground idle analysis in useMusicAiSync handles background batches gently.
}

export async function unregisterMusicAiBackgroundTask() {
  // No OS background task to unregister in web browsers.
}
