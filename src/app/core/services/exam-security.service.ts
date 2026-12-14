import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { ViolationEpisode } from '../exam-timing';
import type { ExamViolation, ViolationKind } from '../exam-violation-queue';

@Injectable()
export class ExamSecurityService {
  private readonly document = inject(DOCUMENT);
  private listeners?: AbortController;
  private blurTimer?: ReturnType<typeof setTimeout>;

  async fullscreen(zone: HTMLElement): Promise<void> {
    if (this.document.fullscreenElement === zone) return;
    if (!zone.requestFullscreen) throw new Error('fullscreenUnavailable');
    try { await zone.requestFullscreen(); }
    catch { throw new Error('fullscreenUnavailable'); }
  }

  monitor(zone: HTMLElement, expectFullscreen: boolean, report: (event: ExamViolation) => void): void {
    this.stop();
    const window = this.document.defaultView;
    if (!window) return;
    this.listeners = new AbortController();
    const options = {signal: this.listeners.signal};
    const episodes = new ViolationEpisode();
    const observe = (kind: ViolationKind) => {
      if (episodes.observe(kind, performance.now())) report({kind, event_id: crypto.randomUUID()});
    };
    const clearBlur = () => clearTimeout(this.blurTimer);
    const returnIfFocused = () => {
      if (!this.document.hidden && this.document.hasFocus()) episodes.returned();
    };

    this.document.addEventListener('visibilitychange', () => {
      clearBlur();
      if (this.document.hidden) observe('hidden');
      else returnIfFocused();
    }, options);
    let trackFullscreen = expectFullscreen;
    this.document.addEventListener('fullscreenchange', () => {
      if (this.document.fullscreenElement === zone) {
        trackFullscreen = true;
        episodes.enteredFullscreen();
      } else if (trackFullscreen) {
        observe('fullscreen');
      }
    }, options);
    window.addEventListener('blur', () => {
      clearBlur();
      this.blurTimer = setTimeout(() => {
        if (this.document.hidden) observe('hidden');
        else if (!this.document.hasFocus()) observe('blur');
      }, 350);
    }, options);
    window.addEventListener('focus', () => { clearBlur(); returnIfFocused(); }, options);

    const block = (event: Event) => event.preventDefault();
    for (const name of ['copy', 'cut', 'paste', 'contextmenu']) zone.addEventListener(name, block, options);
    window.addEventListener('beforeunload', event => {
      event.preventDefault();
      event.returnValue = true;
    }, options);
    if (expectFullscreen && this.document.fullscreenElement !== zone) observe('fullscreen');
  }

  stop(): void {
    this.listeners?.abort();
    this.listeners = undefined;
    clearTimeout(this.blurTimer);
  }

  exit(zone: HTMLElement | undefined): void {
    this.stop();
    if (zone && this.document.fullscreenElement === zone) void this.document.exitFullscreen().catch(() => {});
  }
}
