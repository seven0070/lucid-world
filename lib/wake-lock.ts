'use client';

export type WakeLockStatus = 'idle' | 'active' | 'unsupported' | 'denied';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/**
 * Manages the Screen Wake Lock API so overnight REM cue schedulers stay active
 * on phones and laptops, re-acquiring automatically when the tab returns to foreground.
 */
export class ScreenWakeLockController {
  private sentinel: WakeLockSentinelLike | null = null;
  private wanted = false;
  private status: WakeLockStatus = 'idle';
  private onChange?: (status: WakeLockStatus) => void;
  private visibilityHandler: (() => void) | null = null;

  constructor(onChange?: (status: WakeLockStatus) => void) {
    this.onChange = onChange;
  }

  private setStatus(next: WakeLockStatus): void {
    this.status = next;
    this.onChange?.(next);
  }

  public getStatus(): WakeLockStatus {
    return this.status;
  }

  public async acquire(): Promise<WakeLockStatus> {
    this.wanted = true;
    if (typeof navigator === 'undefined') {
      this.setStatus('unsupported');
      return this.status;
    }
    const nav = navigator as unknown as NavigatorWithWakeLock;
    if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') {
      this.setStatus('unsupported');
      return this.status;
    }

    if (!this.visibilityHandler && typeof document !== 'undefined') {
      this.visibilityHandler = () => {
        if (this.wanted && document.visibilityState === 'visible' && (!this.sentinel || this.sentinel.released)) {
          void this.requestSentinel();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    return this.requestSentinel();
  }

  private async requestSentinel(): Promise<WakeLockStatus> {
    if (this.sentinel && !this.sentinel.released) {
      this.setStatus('active');
      return this.status;
    }
    const nav = navigator as unknown as NavigatorWithWakeLock;
    if (!nav.wakeLock) {
      this.setStatus('unsupported');
      return this.status;
    }
    try {
      const sentinel = await nav.wakeLock.request('screen');
      if (!this.wanted) {
        try {
          await sentinel.release();
        } catch {
          // ignore release error
        }
        return this.status;
      }
      this.sentinel = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (!this.wanted) {
          this.setStatus('idle');
        }
      });
      this.setStatus('active');
    } catch {
      if (this.wanted) {
        this.setStatus('denied');
      }
    }
    return this.status;
  }

  public async release(): Promise<void> {
    this.wanted = false;
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    const current = this.sentinel;
    this.sentinel = null;
    if (current && !current.released) {
      try {
        await current.release();
      } catch {
        // ignore release error
      }
    }
    this.setStatus('idle');
  }
}
