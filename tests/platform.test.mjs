import assert from 'node:assert/strict';
import {test} from 'node:test';
import {accessRedirect, dashboard} from '../src/app/core/access.ts';
import {deadlineOnMonotonicClock, secondsUntil, ViolationEpisode} from '../src/app/core/exam-timing.ts';
import {csv} from '../src/app/core/download.ts';

test('auth and role guards redirect anonymous users, recovery sessions and users outside their workspace', () => {
  assert.equal(accessRedirect(undefined, false), '/login');
  assert.equal(accessRedirect('student', false, ['professor']), dashboard('student'));
  assert.equal(accessRedirect('professor', false, ['student']), dashboard('professor'));
  assert.equal(accessRedirect('professor', false, ['professor']), null);
  assert.equal(accessRedirect('student', true, ['student']), '/reset-password');
});

test('deadline follows the server and survives timer suspension', () => {
  const deadline = deadlineOnMonotonicClock('2026-12-14T12:15:30Z', '2026-12-14T12:15:00Z', 1000, 1400);
  assert.equal(deadline, 31200);
  assert.equal(secondsUntil(deadline, 1400), 30);
  assert.equal(secondsUntil(deadline, 31000), 1);
  assert.equal(secondsUntil(deadline, 51000), 0);
});

test('blur, fullscreen exit and hidden events count once until the user returns', () => {
  const episode = new ViolationEpisode();
  assert.equal(episode.observe('fullscreen', 0), true);
  assert.equal(episode.observe('hidden', 80), false);
  assert.equal(episode.observe('blur', 8000), false);
  episode.returned();
  assert.equal(episode.observe('blur', 9500), true);
  episode.returned();
  assert.equal(episode.observe('fullscreen', 9600), false);
  episode.enteredFullscreen();
  assert.equal(episode.observe('fullscreen', 11500), true);
});

test('CSV escapes formula-like text and preserves numerical negative grades', () => {
  assert.equal(csv([[' =1+1', -10, 'Quiz "A"', 'Line\nTwo']]), '"\' =1+1","-10","Quiz ""A""","Line\nTwo"');
});
