import type { ViolationKind } from './exam-violation-queue';

export function deadlineOnMonotonicClock(deadline: string, serverNow: string, sent: number, received: number): number {
  return received + Date.parse(deadline) - Date.parse(serverNow) - Math.max(0, received - sent) / 2;
}

export function secondsUntil(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export class ViolationEpisode {
  private focusAway = false;
  private fullscreenAway = false;
  private pendingFullscreenAt: number | undefined;

  observe(kind: ViolationKind, now: number): boolean {
    if (kind === 'fullscreen') {
      if (this.fullscreenAway) return false;
      this.fullscreenAway = true;
      if (this.focusAway) return false;
      this.pendingFullscreenAt = now;
      return true;
    }

    if (this.focusAway) return false;
    this.focusAway = true;
    // A fullscreen exit can be reported just before the corresponding loss of visibility or focus.
    const followsFullscreen = this.pendingFullscreenAt !== undefined && now - this.pendingFullscreenAt < 1200;
    this.pendingFullscreenAt = undefined;
    return !followsFullscreen;
  }

  returned(): void { this.focusAway = false; }

  enteredFullscreen(): void {
    this.fullscreenAway = false;
    this.pendingFullscreenAt = undefined;
  }
}
