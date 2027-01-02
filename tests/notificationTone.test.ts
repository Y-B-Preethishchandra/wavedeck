import assert from 'node:assert/strict';
import test from 'node:test';
import { inferNotificationTone, withAlpha } from '../src/utils/notificationTone';

test('inferNotificationTone classifies failure, validation, and unsupported messages as error', () => {
  assert.equal(inferNotificationTone('Could not play this track: file missing'), 'error');
  assert.equal(inferNotificationTone('Loop end must be at least 0.5 seconds after loop start.'), 'error');
  assert.equal(inferNotificationTone('Web Audio equalizer is unsupported in this browser.'), 'error');
  assert.equal(inferNotificationTone('Enter a name for this smart playlist.'), 'error');
  assert.equal(inferNotificationTone('Add at least one valid smart playlist rule.'), 'error');
  assert.equal(inferNotificationTone('Need at least 3 queued songs for AI Smooth Mix ordering.'), 'error');
  assert.equal(inferNotificationTone('Skipped unavailable track: Missing.mp3'), 'error');
  assert.equal(inferNotificationTone('Allow notifications to use Android background playback controls.'), 'error');
  assert.equal(inferNotificationTone('Audio output routing (Speaker / Earpiece) requires Android 12 or later.'), 'error');
  assert.equal(inferNotificationTone('Snapshot failed: stream blocked'), 'error');
});

test('inferNotificationTone classifies status and confirmation messages as info', () => {
  assert.equal(inferNotificationTone(''), 'info');
  assert.equal(inferNotificationTone('Sleep timer set for 15 minutes.'), 'info');
  assert.equal(inferNotificationTone('Playback queue cleared.'), 'info');
  assert.equal(inferNotificationTone('Added 4 songs to “Favorites”.'), 'info');
  assert.equal(inferNotificationTone('Equalizer preset “Warm” saved.'), 'info');
  assert.equal(inferNotificationTone('IPTV on-device AI features enabled.'), 'info');
  assert.equal(inferNotificationTone('No duplicate tracks found.'), 'info');
  assert.equal(inferNotificationTone('Removed 2 unavailable tracks from library.'), 'info');
});

test('withAlpha converts hex and rgb colors cleanly', () => {
  assert.equal(withAlpha('#1B1829', 0.8), 'rgba(27, 24, 41, 0.8)');
  assert.equal(withAlpha('#fff', 0.5), 'rgba(255, 255, 255, 0.5)');
  assert.equal(withAlpha('rgba(10, 20, 30, 0.2)', 0.9), 'rgba(10, 20, 30, 0.9)');
  assert.equal(withAlpha('#10110F', 2), 'rgba(16, 17, 15, 1)');
});
