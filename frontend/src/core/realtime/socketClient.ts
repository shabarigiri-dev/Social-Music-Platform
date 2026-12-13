import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '../store/useAuthStore';
import { resolveSocketUrl } from '../api/envUrls';

const SOCKET_ORIGIN = resolveSocketUrl();
const CLOCK_SAMPLE_COUNT = 4;
const CLOCK_RESYNC_INTERVAL_MS = 25_000;

export interface SyncTelemetry {
  offsetMs: number;
  rttMs: number;
  samples: number;
  lastSyncedAt: number | null;
}

class RealtimeSocketManager {
  private socket: Socket | null = null;
  private serverClockOffsetMs = 0;
  private bestRttMs = Infinity;
  private syncSamples = 0;
  private lastSyncedAt: number | null = null;
  private calibrationTimer: number | null = null;
  private calibrationBurstTimers: number[] = [];
  private listeners = new Set<(telemetry: SyncTelemetry) => void>();
  private recoveryListeners = new Set<() => void>();
  private networkListenersBound = false;

  private bindNetworkListeners(): void {
    if (this.networkListenersBound || typeof window === 'undefined') return;
    this.networkListenersBound = true;
    window.addEventListener('online', this.handleNetworkOrVisibilityResume);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private unbindNetworkListeners(): void {
    if (!this.networkListenersBound || typeof window === 'undefined') return;
    this.networkListenersBound = false;
    window.removeEventListener('online', this.handleNetworkOrVisibilityResume);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      this.handleNetworkOrVisibilityResume();
    }
  };

  private handleNetworkOrVisibilityResume = (): void => {
    const s = this.socket;
    if (!s) return;
    const token = useAuthStore.getState().accessToken;
    if (token) s.auth = { token };

    if (!s.connected) {
      s.connect();
      return;
    }

    // Fast heartbeat probe detects zombie half-open WebSockets within 2s instead of waiting 25-45s pingTimeout
    let settled = false;
    const zombieTimer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      s.disconnect().connect();
    }, 2000);

    s.emit('sync:ping', { clientSentAt: Date.now(), seq: this.syncSamples + 1 }, (ack?: { ok?: boolean }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(zombieTimer);
      if (ack?.ok) {
        for (const cb of this.recoveryListeners) {
          cb();
        }
      }
    });
  };

  private emitTelemetry(): void {
    const snapshot = this.getSyncTelemetry();
    for (const cb of this.listeners) {
      cb(snapshot);
    }
  }

  private clearCalibrationTimers(): void {
    if (this.calibrationTimer !== null) {
      window.clearInterval(this.calibrationTimer);
      this.calibrationTimer = null;
    }
    for (const id of this.calibrationBurstTimers) {
      window.clearTimeout(id);
    }
    this.calibrationBurstTimers = [];
  }

  public sendSinglePing(seq = 0): Promise<void> {
    return new Promise((resolve) => {
      const s = this.socket;
      if (!s || !s.connected) {
        resolve();
        return;
      }
      const sentAt = Date.now();
      s.emit(
        'sync:ping',
        { clientSentAt: sentAt, seq },
        (ack?: { ok?: boolean; data?: { serverTimeMs: number } }) => {
          if (ack?.ok && ack.data) {
            const recvAt = Date.now();
            const rtt = Math.max(0, recvAt - sentAt);
            const estimatedOffset = ack.data.serverTimeMs - (sentAt + Math.floor(rtt / 2));

            // Select minimum-RTT sample (lowest network queuing asymmetry) or smooth drift update
            if (this.syncSamples === 0 || rtt <= this.bestRttMs + 12) {
              this.bestRttMs = Math.min(this.bestRttMs, rtt);
              this.serverClockOffsetMs = estimatedOffset;
            } else {
              // Gentle EWMA toward fresher measurement if RTT spiked slightly
              this.serverClockOffsetMs = Math.round(this.serverClockOffsetMs * 0.75 + estimatedOffset * 0.25);
            }
            this.syncSamples += 1;
            this.lastSyncedAt = recvAt;
            this.emitTelemetry();
          }
          resolve();
        },
      );
    });
  }

  public calibrateClock(): void {
    for (const id of this.calibrationBurstTimers) {
      window.clearTimeout(id);
    }
    this.calibrationBurstTimers = [];
    this.bestRttMs = Infinity;

    for (let i = 0; i < CLOCK_SAMPLE_COUNT; i++) {
      const delayMs = i * 70;
      const timerId = window.setTimeout(() => {
        void this.sendSinglePing(i + 1);
      }, delayMs);
      this.calibrationBurstTimers.push(timerId);
    }
  }

  public connect(): Socket | null {
    const token = useAuthStore.getState().accessToken;
    if (!token) return null;

    if (this.socket) {
      this.socket.auth = { token };
      if (!this.socket.connected) {
        this.socket.connect();
      }
      return this.socket;
    }

    const s = io(`${SOCKET_ORIGIN}/realtime`, {
      path: '/realtime',
      auth: { token },
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 5000,
      randomizationFactor: 0.4,
    });

    this.bindNetworkListeners();

    s.on('connect', () => {
      this.calibrateClock();
      this.clearCalibrationTimers();
      this.calibrationTimer = window.setInterval(() => {
        void this.sendSinglePing(this.syncSamples + 1);
      }, CLOCK_RESYNC_INTERVAL_MS);
    });

    s.on('notif:new', (notif: { title?: string; body?: string }) => {
      const store = useAuthStore.getState();
      store.setUnreadNotifications(store.unreadNotifications + 1);
      store.pushToast('info', notif.title ? `${notif.title}: ${notif.body ?? ''}` : 'New notification');
    });

    s.on('user:banned', (payload: { reason?: string }) => {
      useAuthStore.getState().pushToast('error', `Account suspended: ${payload.reason ?? 'Policy violation'}`);
      useAuthStore.getState().clearSession();
      this.disconnect();
    });

    this.socket = s;
    return s;
  }

  public getSocket(): Socket | null {
    return this.socket;
  }

  public getEstimatedServerNow(): number {
    return Date.now() + this.serverClockOffsetMs;
  }

  public getSyncTelemetry(): SyncTelemetry {
    return {
      offsetMs: this.serverClockOffsetMs,
      rttMs: Number.isFinite(this.bestRttMs) ? this.bestRttMs : 0,
      samples: this.syncSamples,
      lastSyncedAt: this.lastSyncedAt,
    };
  }

  public subscribeTelemetry(cb: (telemetry: SyncTelemetry) => void): () => void {
    this.listeners.add(cb);
    cb(this.getSyncTelemetry());
    return () => {
      this.listeners.delete(cb);
    };
  }

  public subscribeRecovery(cb: () => void): () => void {
    this.recoveryListeners.add(cb);
    return () => {
      this.recoveryListeners.delete(cb);
    };
  }

  public disconnect(): void {
    this.unbindNetworkListeners();
    this.clearCalibrationTimers();
    this.bestRttMs = Infinity;
    this.syncSamples = 0;
    this.lastSyncedAt = null;
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

export const socketManager = new RealtimeSocketManager();
