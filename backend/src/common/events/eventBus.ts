import { EventEmitter } from 'node:events';

export interface DomainEvents {
  'auth.security_email': { to: string; subject: string; body: string };
  'social.user_blocked': { blockerId: string; blockedId: string };
  'social.notification': {
    recipientId: string;
    actorId?: string | null;
    category: 'FRIEND_REQUEST' | 'FRIEND_ACCEPTED' | 'ROOM_INVITE' | 'PLAYLIST_COLLAB' | 'MODERATION' | 'SYSTEM';
    title: string;
    body: string;
    actionUrl?: string | null;
  };
  'moderation.user_suspended': { userId: string; reason: string };
  'moderation.room_force_closed': { roomId: string; reason: string };
}

class TypedEventBus {
  private readonly emitter = new EventEmitter();

  public emit<K extends keyof DomainEvents>(event: K, payload: DomainEvents[K]): void {
    this.emitter.emit(event, payload);
  }

  public on<K extends keyof DomainEvents>(event: K, listener: (payload: DomainEvents[K]) => void): void {
    this.emitter.on(event, listener);
  }
}

export const eventBus = new TypedEventBus();
