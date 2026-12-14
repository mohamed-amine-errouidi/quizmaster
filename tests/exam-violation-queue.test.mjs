import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ViolationEpisode} from '../src/app/core/exam-timing.ts';
import {ExamViolationQueue} from '../src/app/core/exam-violation-queue.ts';

class TestStorage {
  entries = new Map();
  get length() { return this.entries.size; }
  key(index) { return [...this.entries.keys()][index] ?? null; }
  getItem(key) { return this.entries.get(key) ?? null; }
  setItem(key, value) { this.entries.set(key, value); }
  removeItem(key) { this.entries.delete(key); }
}

const first = {event_id: '10000000-0000-4000-8000-000000000001', kind: 'hidden'};
const second = {event_id: '10000000-0000-4000-8000-000000000002', kind: 'fullscreen'};
const third = {event_id: '10000000-0000-4000-8000-000000000003', kind: 'blur'};

test('unsent events survive a reload and only acknowledged events disappear', () => {
  const storage = new TestStorage();
  const openQueue = () => new ExamViolationQueue('student', 'attempt', () => storage);
  const offline = openQueue();
  offline.enqueue(first);
  offline.enqueue(second);
  offline.enqueue(third);

  const reconnected = openQueue();
  assert.deepEqual(reconnected.next(), first);
  // A lost HTTP response leaves the event pending. The retry uses the same UUID.
  assert.deepEqual(openQueue().next(), first);
  reconnected.acknowledge(first.event_id);
  assert.deepEqual(reconnected.next(), second);
  reconnected.acknowledge(second.event_id);
  assert.deepEqual(reconnected.next(), third);
  reconnected.clear();
  assert.equal(openQueue().next(), undefined);
});

test('tabs preserve each other’s events and account or attempt queues remain separate', () => {
  const storage = new TestStorage();
  const scope = (student, attempt) => new ExamViolationQueue(student, attempt, () => storage);
  const primary = scope('student', 'attempt');
  const secondTab = scope('student', 'attempt');
  primary.enqueue(first);
  secondTab.enqueue(second);
  scope('someone-else', 'attempt').enqueue(third);
  primary.acknowledge(first.event_id);
  assert.deepEqual(secondTab.next(), second);
  assert.equal(scope('student', 'different-attempt').next(), undefined);
  secondTab.clear();
  assert.deepEqual(scope('someone-else', 'attempt').next(), third);
});

test('an unavailable storage keeps the queue available in the current page', () => {
  const queue = new ExamViolationQueue('student', 'attempt', () => { throw new Error('Storage blocked'); });
  queue.enqueue(first);
  assert.deepEqual(queue.next(), first);
  queue.acknowledge(first.event_id);
  assert.equal(queue.next(), undefined);
});

test('simultaneous signals merge in either order, but a real return allows a new episode immediately', () => {
  const fullscreenFirst = new ViolationEpisode();
  assert.equal(fullscreenFirst.observe('fullscreen', 0), true);
  assert.equal(fullscreenFirst.observe('blur', 350), false);
  assert.equal(fullscreenFirst.observe('hidden', 350), false);
  fullscreenFirst.returned();
  assert.equal(fullscreenFirst.observe('hidden', 500), true);

  const hiddenFirst = new ViolationEpisode();
  assert.equal(hiddenFirst.observe('hidden', 0), true);
  assert.equal(hiddenFirst.observe('blur', 0), false);
  assert.equal(hiddenFirst.observe('fullscreen', 0), false);
  hiddenFirst.returned();
  hiddenFirst.enteredFullscreen();
  assert.equal(hiddenFirst.observe('fullscreen', 200), true);
  assert.equal(hiddenFirst.observe('fullscreen', 210), false);
  hiddenFirst.enteredFullscreen();
  assert.equal(hiddenFirst.observe('fullscreen', 250), true);
});
