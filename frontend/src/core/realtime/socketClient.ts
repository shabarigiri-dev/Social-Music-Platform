import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '../store/useAuthStore';
import { resolveSocketUrl } from '../api/envUrls';

const SOCKET_ORIGIN = resolveSocketUrl();

class RealtimeSocketManager {
  private socket: Socket | null = null;
  private serverClockOffsetMs = 0;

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
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    s.on('connect', () => {
      const sentAt = Date.now();
      s.emit('sync:ping', { clientSentAt: sentAt }, (ack: { ok?: boolean; data?: { serverTimeMs: number } }) => {
        if (ack?.ok && ack.data) {
          const rtt = Date.now() - sentAt;
          this.serverClockOffsetMs = ack.data.serverTimeMs - Date.now() + Math.floor(rtt / 2);
        }
      });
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

  public disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

export const socketManager = new RealtimeSocketManager();
