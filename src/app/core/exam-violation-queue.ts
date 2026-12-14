export type ViolationKind = 'hidden' | 'fullscreen' | 'blur';

export interface ExamViolation {
  event_id: string;
  kind: ViolationKind;
}

interface QueuedViolation extends ExamViolation {
  queuedAt: number;
}

/** Independent storage keys keep writes and acknowledgements from overwriting another tab's events. */
export class ExamViolationQueue {
  private readonly prefix: string;
  private readonly storage: () => Storage | undefined;
  private readonly inMemory = new Map<string, QueuedViolation>();
  private readonly acknowledged = new Set<string>();

  constructor(studentId: string, attemptId: string, storage: () => Storage | undefined) {
    this.storage = storage;
    this.prefix = `quizmaster.exam-violations.v1.${studentId}.${attemptId}.`;
  }

  enqueue(event: ExamViolation): void {
    const queued = {...event, queuedAt: Date.now()};
    try {
      const storage = this.storage();
      if (storage) {
        storage.setItem(this.prefix + event.event_id, JSON.stringify(queued));
        return;
      }
    } catch { /* Keep retrying while the current page is open. */ }
    this.inMemory.set(event.event_id, queued);
  }

  next(): ExamViolation | undefined {
    const [first] = this.pending();
    return first && {event_id: first.event_id, kind: first.kind};
  }

  acknowledge(eventId: string): void {
    this.inMemory.delete(eventId);
    try {
      this.storage()?.removeItem(this.prefix + eventId);
    } catch {
      // A storage error must not resend an event acknowledged in this page.
      this.acknowledged.add(eventId);
    }
  }

  clear(): void {
    for (const event of this.pending()) this.acknowledge(event.event_id);
  }

  private pending(): QueuedViolation[] {
    const events = new Map(this.inMemory);
    try {
      const storage = this.storage();
      for (let index = 0; storage && index < storage.length; index++) {
        const key = storage.key(index);
        if (!key?.startsWith(this.prefix)) continue;
        const eventId = key.slice(this.prefix.length);
        if (this.acknowledged.has(eventId) || !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(eventId)) continue;
        const value = storage.getItem(key);
        if (!value) continue;
        try {
          const event = JSON.parse(value) as Partial<QueuedViolation> | null;
          if (event?.event_id === eventId && Number.isFinite(event.queuedAt) &&
              (event.kind === 'hidden' || event.kind === 'fullscreen' || event.kind === 'blur')) {
            events.set(eventId, event as QueuedViolation);
          }
        } catch { /* Ignore malformed entries without discarding other events. */ }
      }
    } catch { /* Browser storage may be unavailable. */ }
    return [...events.values()].sort((left, right) => left.queuedAt - right.queuedAt);
  }
}
