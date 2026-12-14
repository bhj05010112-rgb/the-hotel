import Peer, { type DataConnection } from 'peerjs';
import {
  BADGE_DEFS,
  BadgeId,
  CLASS_DEFS,
  ChapterId,
  CreatorGiftKind,
  EquippedInventoryItem,
  GamePhase,
  MultiplayerChatMessage,
  MultiplayerHudState,
  PlayerClassId,
  RemotePlayerState,
  SyncedWorldEvent,
} from './types';

export interface LocalTransformPayload {
  name: string;
  classId: PlayerClassId;
  chapter: ChapterId;
  floor: number;
  phase: GamePhase;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  cartMounted: boolean;
  cartDistanceKm: number;
  featuredBadgeId: BadgeId | null;
  equippedItem: EquippedInventoryItem;
  creatorEvil?: boolean;
}

interface MultiplayerCallbacks {
  onStateChange: () => void;
  onWorldEvents: (events: SyncedWorldEvent[]) => void;
  onChat: (msg: MultiplayerChatMessage) => void;
  onRoomSeed?: (seed: number) => void;
  onCreatorCoinGift?: (
    fromName: string,
    amount: number,
    targetAll: boolean,
    giftKind: CreatorGiftKind,
  ) => void;
  onCreatorGiftResult?: (result: {
    ok: boolean;
    targetName: string;
    matchedNames: string[];
    amount: number;
    giftKind: CreatorGiftKind;
  }) => void;
  onRevivedByTeammate?: (fromName: string, chapter: number) => void;
}

interface GuestSession {
  conn: DataConnection;
  playerId: string;
  joined: boolean;
  state: RemotePlayerState;
}

const ROOM_PEER_PREFIX = 'ds-hotel-shaft-r7k9-';

const VALID_EVENT_KINDS = new Set<SyncedWorldEvent['kind']>([
  'door',
  'drawer',
  'loot',
  'coin',
  'breaker',
  'fuel',
  'gear',
  'generator',
  'valve',
  'core_rod',
]);

const VALID_PHASES = new Set<GamePhase>([
  'title',
  'lobby',
  'descending',
  'cutscene',
  'exploring',
  'paused',
  'gameover',
  'victory',
]);

const PEER_OPTIONS = {
  debug: 0,
  secure: true,
  pingInterval: 4000,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
      { urls: 'stun:stun4.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
      {
        urls: [
          'turn:eu-0.turn.peerjs.com:3478',
          'turn:eu-0.turn.peerjs.com:3478?transport=tcp',
          'turn:us-0.turn.peerjs.com:3478',
          'turn:us-0.turn.peerjs.com:3478?transport=tcp',
        ],
        username: 'peerjs',
        credential: 'peerjsp',
      },
    ],
  },
};

function getEventFloorKey(chapter: number, floor: number): string {
  return chapter === 2 ? '2:run' : `${chapter}:${floor}`;
}

function generateFourDigitCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function sanitizeFourDigitCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 4);
}

function sanitizeName(raw: unknown, fallbackId: string): string {
  if (typeof raw !== 'string') return `벨보이-${fallbackId.slice(0, 4)}`;
  const cleaned = raw.replace(/[\r\n\t<>]/g, '').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : `벨보이-${fallbackId.slice(0, 4)}`;
}

function clampNum(raw: unknown, min: number, max: number, fallback = 0): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, raw));
}

function coerceClassId(raw: unknown): PlayerClassId {
  if (typeof raw === 'string' && raw in CLASS_DEFS) {
    return raw as PlayerClassId;
  }
  return 'rookie';
}

function coercePhase(raw: unknown): GamePhase {
  if (typeof raw === 'string' && VALID_PHASES.has(raw as GamePhase)) {
    return raw as GamePhase;
  }
  return 'lobby';
}

function coerceBadgeId(raw: unknown): BadgeId | null {
  if (typeof raw === 'string' && BADGE_DEFS.some((b) => b.id === raw)) {
    return raw as BadgeId;
  }
  return null;
}

function coerceEquippedItem(raw: unknown): EquippedInventoryItem {
  if (raw === 'crucifix' || raw === 'bandage') return raw;
  return 'none';
}

function normalizeRemotePlayer(raw: Record<string, unknown>): RemotePlayerState {
  const ch = Number(raw.chapter);
  const chapter = (ch >= 1 && ch <= 8 ? Math.round(ch) : 1) as ChapterId;
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? '벨보이'),
    classId: coerceClassId(raw.classId),
    chapter,
    floor: Number.isFinite(Number(raw.floor)) ? Number(raw.floor) : 1,
    phase: coercePhase(raw.phase),
    x: Number(raw.x) || 0,
    y: Number(raw.y) || 0,
    z: Number(raw.z) || 0,
    yaw: Number(raw.yaw) || 0,
    speed: Number(raw.speed) || 0,
    cartMounted: Boolean(raw.cartMounted),
    cartDistanceKm: Number(raw.cartDistanceKm) || 0,
    featuredBadgeId: coerceBadgeId(raw.featuredBadgeId),
    equippedItem: coerceEquippedItem(raw.equippedItem),
    creatorEvil: Boolean(raw.creatorEvil),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export class MultiplayerClient {
  private peer: Peer | null = null;
  private guestConn: DataConnection | null = null;
  private hostGuests = new Map<DataConnection, GuestSession>();
  private hostEventsByFloor = new Map<string, Map<string, SyncedWorldEvent>>();

  private joinTimeoutTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private disposed = false;

  private connected = false;
  private connecting = false;
  private isHost = false;
  private roomId = '';
  private roomSeed: number | null = null;
  private playerId: string | null = null;
  private playerName = '';
  private errorMessage: string | null = null;
  private pendingInviteRoom: string | null = null;

  private peers = new Map<string, RemotePlayerState>();
  private chatMessages: MultiplayerChatMessage[] = [];
  private hudDirty = true;
  private cachedHudState: MultiplayerHudState | null = null;
  private lastSendTime = 0;
  private lastSentSig = '';
  private latestTransform: LocalTransformPayload | null = null;
  private creatorToken: string | null = null;
  private callbacks: MultiplayerCallbacks;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;

    try {
      const savedTok = sessionStorage.getItem('deepshaft_creator_token');
      if (savedTok && savedTok.trim()) {
        this.creatorToken = savedTok.trim();
      }
    } catch {
      // ignore
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const urlRoom = params.get('room');
      if (urlRoom) {
        const digits = sanitizeFourDigitCode(urlRoom);
        if (digits.length === 4) {
          this.pendingInviteRoom = digits;
          this.roomId = digits;
        }
      }
    } catch {
      // ignore
    }

    try {
      const savedName = localStorage.getItem('deepshaft_mp_name');
      if (savedName && savedName.trim()) {
        this.playerName = savedName.trim().slice(0, 18);
      } else {
        const num = Math.floor(1000 + Math.random() * 9000);
        this.playerName = `벨보이-${num}`;
        localStorage.setItem('deepshaft_mp_name', this.playerName);
      }
    } catch {
      this.playerName = `벨보이-${Math.floor(1000 + Math.random() * 9000)}`;
    }
  }

  public getPendingInviteRoom(): string | null {
    return this.pendingInviteRoom;
  }

  public getPlayerName(): string {
    return this.playerName;
  }

  public getRoomId(): string {
    return this.roomId;
  }

  public getRoomSeed(): number | null {
    return this.roomSeed;
  }

  public getIsHost(): boolean {
    return this.isHost;
  }

  public getRemotePlayers(): RemotePlayerState[] {
    return Array.from(this.peers.values());
  }

  public isConnected(): boolean {
    if (!this.connected || !this.peer || this.peer.destroyed) return false;
    if (this.isHost) return true;
    return this.guestConn !== null && this.guestConn.open;
  }

  private markHudDirty(): void {
    this.hudDirty = true;
  }

  public getHudState(): MultiplayerHudState {
    if (!this.hudDirty && this.cachedHudState) {
      return this.cachedHudState;
    }
    const allPlayers: RemotePlayerState[] = [];
    this.peers.forEach((p) => allPlayers.push(p));
    allPlayers.sort((a, b) => a.name.localeCompare(b.name));
    this.cachedHudState = {
      connected: this.connected,
      connecting: this.connecting,
      isHost: this.isHost,
      roomId: this.roomId,
      playerId: this.playerId,
      playerName: this.playerName,
      players: allPlayers,
      chatMessages: this.chatMessages.slice(-20),
      errorMessage: this.errorMessage,
    };
    this.hudDirty = false;
    return this.cachedHudState;
  }

  public createRoom(initialTransform?: LocalTransformPayload): void {
    if (this.disposed) return;
    if (initialTransform) {
      this.latestTransform = initialTransform;
    }
    this.teardownTransport(false);

    const code = generateFourDigitCode();
    const seed = Math.floor(Math.random() * 0x7fffffff) || 1337;
    this.isHost = true;
    this.playerId = 'host';
    this.roomSeed = seed;
    this.roomId = code;
    this.connected = false;
    this.connecting = true;
    this.errorMessage = null;
    this.hostEventsByFloor.clear();
    this.peers.clear();
    this.chatMessages = [];
    this.markHudDirty();
    this.callbacks.onStateChange();

    this.openHostPeer(code, 0);
  }

  public joinRoom(roomCode: string, initialTransform?: LocalTransformPayload): void {
    if (this.disposed) return;
    if (initialTransform) {
      this.latestTransform = initialTransform;
    }

    const digits = sanitizeFourDigitCode(roomCode);
    if (digits.length !== 4) {
      this.errorMessage = '4자리 숫자 방 코드를 입력해 주세요 (예: 4829)';
      this.markHudDirty();
      this.callbacks.onStateChange();
      return;
    }

    if (!this.isHost && this.connected && this.guestConn?.open && this.roomId === digits) {
      return;
    }

    this.teardownTransport(false);

    this.isHost = false;
    this.playerId = null;
    this.roomSeed = null;
    this.roomId = digits;
    this.connected = false;
    this.connecting = true;
    this.errorMessage = null;
    this.peers.clear();
    this.chatMessages = [];
    this.markHudDirty();
    this.callbacks.onStateChange();

    this.openGuestPeer(digits);
  }

  public connect(roomId?: string, initialTransform?: LocalTransformPayload): void {
    if (roomId) {
      this.joinRoom(roomId, initialTransform);
    } else if (this.pendingInviteRoom) {
      const code = this.pendingInviteRoom;
      this.pendingInviteRoom = null;
      this.joinRoom(code, initialTransform);
    } else {
      this.createRoom(initialTransform);
    }
  }

  public disconnect(): void {
    if (this.isHost) {
      this.broadcastToGuests({ type: 'room:closed' });
    } else if (this.guestConn && this.guestConn.open) {
      try {
        this.guestConn.send({ type: 'leave' });
      } catch {
        // ignore
      }
    }
    this.teardownTransport(true);
    this.callbacks.onStateChange();
  }

  public setPlayerName(nextName: string): void {
    const cleaned = nextName.replace(/[\r\n\t<>]/g, '').trim().slice(0, 18);
    if (!cleaned) return;
    this.playerName = cleaned;
    try {
      localStorage.setItem('deepshaft_mp_name', cleaned);
    } catch {
      // ignore
    }
    this.markHudDirty();
    if (this.latestTransform) {
      this.latestTransform.name = cleaned;
      this.forceSendTransform();
    }
    this.callbacks.onStateChange();
  }

  public setCreatorToken(token: string | null): void {
    this.creatorToken = token;
    try {
      if (token) {
        sessionStorage.setItem('deepshaft_creator_token', token);
      } else {
        sessionStorage.removeItem('deepshaft_creator_token');
      }
    } catch {
      // ignore
    }
    if (this.isConnected()) {
      this.forceSendTransform();
    }
  }

  public sendChat(text: string): void {
    const cleaned = text.replace(/[\r\n\t]/g, ' ').trim().slice(0, 140);
    if (!cleaned || !this.isConnected()) return;

    if (this.isHost) {
      const hostState = this.buildHostSelfState();
      const chatMsg: MultiplayerChatMessage = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        playerId: 'host',
        name: hostState.name,
        classId: hostState.classId,
        text: cleaned,
        ts: Date.now(),
      };
      this.pushChatMessage(chatMsg, false);
      this.broadcastToGuests({ type: 'chat', message: chatMsg });
      this.callbacks.onStateChange();
      return;
    }

    if (this.guestConn?.open) {
      this.guestConn.send({ type: 'chat', text: cleaned });
    }
  }

  public sendRevivePlayer(targetPlayerId: string): void {
    if (!targetPlayerId || !this.isConnected()) return;

    if (this.isHost) {
      const targetSession = this.findGuestByPlayerId(targetPlayerId);
      if (
        targetSession &&
        targetSession.state.chapter === 2 &&
        (targetSession.state.phase === 'gameover' || targetSession.state.phase === 'cutscene')
      ) {
        try {
          targetSession.conn.send({
            type: 'player:revived',
            fromPlayerId: 'host',
            fromName: this.playerName,
            chapter: 2,
          });
        } catch {
          // ignore
        }
      }
      return;
    }

    if (this.guestConn?.open) {
      this.guestConn.send({
        type: 'player:revive',
        targetPlayerId,
      });
    }
  }

  public sendCreatorCoinGift(targetPlayerId: string, amount: number): void {
    if (!this.isConnected()) return;
    const clampedAmount = Math.max(1, Math.min(999999, Math.round(amount)));
    if (this.isHost) {
      this.processCreatorGift('host', this.playerName, {
        targetPlayerId,
        amount: clampedAmount,
        giftKind: 'coins',
      });
      return;
    }
    this.guestConn?.send({
      type: 'creator:gift_coins',
      targetPlayerId,
      amount: clampedAmount,
      giftKind: 'coins',
    });
  }

  public sendCreatorGiftByName(
    targetName: string,
    amount: number,
    giftKind: CreatorGiftKind = 'coins',
  ): void {
    const cleaned = targetName.replace(/[\r\n\t<>]/g, '').trim().slice(0, 24);
    if (!cleaned || !this.isConnected()) return;
    const clampedAmount = Math.max(1, Math.min(999999, Math.round(amount)));
    if (this.isHost) {
      this.processCreatorGift('host', this.playerName, {
        targetName: cleaned,
        amount: clampedAmount,
        giftKind,
      });
      return;
    }
    this.guestConn?.send({
      type: 'creator:gift_coins',
      targetName: cleaned,
      amount: clampedAmount,
      giftKind,
    });
  }

  public sendWorldEvent(
    kind: SyncedWorldEvent['kind'],
    key: string,
    chapter: number,
    floor: number,
    payload: Record<string, unknown>,
  ): void {
    if (!this.isConnected() || !VALID_EVENT_KINDS.has(kind)) return;

    if (this.isHost) {
      const record: SyncedWorldEvent = {
        key: key.trim().slice(0, 48),
        kind,
        chapter: Math.round(chapter),
        floor: Math.round(floor),
        payload,
        actorId: 'host',
        ts: Date.now(),
      };
      this.recordHostWorldEvent(record);
      this.broadcastToGuests({ type: 'world:event', event: record });
      return;
    }

    if (this.guestConn?.open) {
      this.guestConn.send({
        type: 'world:event',
        kind,
        key,
        chapter,
        floor,
        payload,
      });
    }
  }

  public updateLocalTransform(payload: LocalTransformPayload, force = false): void {
    this.latestTransform = { ...payload };
    if (!this.isConnected()) return;

    const now = performance.now();
    const isMoving = payload.speed > 0.1 ? 1 : 0;
    const sig = `${payload.chapter}:${payload.floor}:${payload.phase}:${payload.classId}:${payload.creatorEvil ? 1 : 0}:${payload.cartMounted}:${payload.featuredBadgeId ?? ''}:${payload.equippedItem}:${isMoving}`;
    const stateChanged = sig !== this.lastSentSig;
    const minInterval = isMoving || stateChanged ? 50 : 480;

    if (!force && !stateChanged && now - this.lastSendTime < minInterval) {
      return;
    }
    if (!force && stateChanged && now - this.lastSendTime < 22) {
      return;
    }

    this.lastSendTime = now;
    this.lastSentSig = sig;

    if (this.isHost) {
      const hostState = this.buildHostSelfState();
      this.broadcastToGuests({ type: 'player:moved', player: hostState });
      return;
    }

    if (this.guestConn?.open) {
      this.guestConn.send({
        type: 'move',
        name: this.playerName,
        classId: payload.classId,
        chapter: payload.chapter,
        floor: payload.floor,
        phase: payload.phase,
        x: Number(payload.x.toFixed(3)),
        y: Number(payload.y.toFixed(3)),
        z: Number(payload.z.toFixed(3)),
        yaw: Number(payload.yaw.toFixed(3)),
        speed: Number(payload.speed.toFixed(2)),
        cartMounted: payload.cartMounted,
        cartDistanceKm: Number(payload.cartDistanceKm.toFixed(2)),
        featuredBadgeId: payload.featuredBadgeId,
        equippedItem: payload.equippedItem,
        creatorEvil: Boolean(payload.creatorEvil),
      });
    }
  }

  private forceSendTransform(): void {
    if (this.latestTransform) {
      this.updateLocalTransform(this.latestTransform, true);
    }
  }

  private openHostPeer(code: string, attempt: number): void {
    let peer: Peer;
    try {
      peer = new Peer(ROOM_PEER_PREFIX + code, PEER_OPTIONS);
    } catch {
      this.connected = false;
      this.connecting = false;
      this.errorMessage = 'PeerJS 호스트 생성에 실패했습니다';
      this.callbacks.onStateChange();
      return;
    }
    this.peer = peer;
    this.roomId = code;

    peer.on('open', () => {
      if (this.disposed || this.peer !== peer) return;
      this.reconnectAttempts = 0;
      this.clearReconnectTimer();
      this.connected = true;
      this.connecting = false;
      this.errorMessage = null;
      this.markHudDirty();
      if (this.roomSeed !== null) {
        this.callbacks.onRoomSeed?.(this.roomSeed);
      }
      this.callbacks.onStateChange();
    });

    peer.on('connection', (conn) => {
      if (this.disposed || this.peer !== peer) {
        conn.close();
        return;
      }
      this.attachHostGuestConnection(conn);
    });

    peer.on('disconnected', () => {
      if (this.disposed || this.peer !== peer || peer.destroyed) return;
      this.schedulePeerReconnect(peer);
    });

    peer.on('error', (err) => {
      if (this.disposed || this.peer !== peer) return;
      if (err.type === 'unavailable-id') {
        if (!this.connected && attempt < 8) {
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          const nextCode = generateFourDigitCode();
          this.openHostPeer(nextCode, attempt + 1);
          return;
        }
        if (this.connected) {
          this.schedulePeerReconnect(peer);
          return;
        }
      }
      const isTransientSignaling =
        err.type === 'network' ||
        err.type === 'socket-closed' ||
        err.type === 'socket-error' ||
        err.type === 'server-error' ||
        err.type === 'disconnected';
      if (this.connected && isTransientSignaling) {
        this.schedulePeerReconnect(peer);
        return;
      }
      this.teardownTransport(false);
      this.errorMessage = isTransientSignaling
        ? '시그널링 서버 연결이 끊어졌습니다. 다시 [방 만들기]를 눌러 주세요.'
        : `멀티플레이 호스트 오류 (${err.type || 'network'})`;
      this.markHudDirty();
      this.callbacks.onStateChange();
    });
  }

  private attachHostGuestConnection(conn: DataConnection): void {
    const guestId = `g-${Math.random().toString(36).slice(2, 10)}`;
    const session: GuestSession = {
      conn,
      playerId: guestId,
      joined: false,
      state: {
        id: guestId,
        name: `벨보이-${guestId.slice(2, 6)}`,
        classId: 'rookie',
        chapter: 1,
        floor: 1,
        phase: 'lobby',
        x: 0,
        y: 0,
        z: 5.4,
        yaw: Math.PI,
        speed: 0,
        cartMounted: false,
        cartDistanceKm: 0,
        featuredBadgeId: null,
        equippedItem: 'none',
        creatorEvil: false,
        updatedAt: Date.now(),
      },
    };
    this.hostGuests.set(conn, session);

    conn.on('data', (raw) => {
      if (this.disposed || !this.isHost) return;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
      this.handleHostMessage(session, raw as Record<string, unknown>);
    });

    const cleanup = () => {
      this.removeHostGuest(conn);
    };

    conn.on('close', cleanup);
    conn.on('error', cleanup);
  }

  private handleHostMessage(session: GuestSession, msg: Record<string, unknown>): void {
    const type = msg.type;
    if (typeof type !== 'string') return;

    if (type === 'join') {
      const s = this.sanitizeIncomingPlayer(session.playerId, msg, session.state);
      session.state = s;
      session.joined = true;
      this.peers.set(s.id, s);
      this.markHudDirty();

      const snapshot: RemotePlayerState[] = [this.buildHostSelfState()];
      this.hostGuests.forEach((other) => {
        if (other.joined && other.playerId !== s.id) {
          snapshot.push(other.state);
        }
      });

      const floorKey = getEventFloorKey(s.chapter, s.floor);
      const floorEvents = Array.from(this.hostEventsByFloor.get(floorKey)?.values() ?? []);

      try {
        session.conn.send({
          type: 'welcome',
          playerId: s.id,
          roomId: this.roomId,
          roomSeed: this.roomSeed,
          players: snapshot,
          worldEvents: floorEvents,
          chat: this.chatMessages.slice(-25),
        });
      } catch {
        // ignore
      }

      this.broadcastToGuests({ type: 'player:joined', player: s }, session.playerId);
      this.callbacks.onStateChange();
      return;
    }

    if (!session.joined) return;

    if (type === 'move') {
      const prev = session.state;
      const prevFloorKey = getEventFloorKey(prev.chapter, prev.floor);
      const nextState = this.sanitizeIncomingPlayer(session.playerId, msg, prev);
      session.state = nextState;
      this.peers.set(nextState.id, nextState);
      if (
        prev.chapter !== nextState.chapter ||
        prev.floor !== nextState.floor ||
        prev.phase !== nextState.phase ||
        prev.classId !== nextState.classId ||
        prev.name !== nextState.name
      ) {
        this.markHudDirty();
      }
      this.broadcastToGuests({ type: 'player:moved', player: nextState }, session.playerId);

      const nextFloorKey = getEventFloorKey(nextState.chapter, nextState.floor);
      if (nextFloorKey !== prevFloorKey) {
        const floorEvents = Array.from(this.hostEventsByFloor.get(nextFloorKey)?.values() ?? []);
        if (floorEvents.length > 0) {
          try {
            session.conn.send({
              type: 'world:snapshot',
              chapter: nextState.chapter,
              floor: nextState.floor,
              worldEvents: floorEvents,
            });
          } catch {
            // ignore
          }
        }
      }
      return;
    }

    if (type === 'world:event') {
      const kindRaw = typeof msg.kind === 'string' ? (msg.kind as SyncedWorldEvent['kind']) : null;
      const keyRaw = typeof msg.key === 'string' ? msg.key.trim().slice(0, 48) : '';
      if (!kindRaw || !VALID_EVENT_KINDS.has(kindRaw) || !keyRaw) return;

      const chapter = Math.round(clampNum(msg.chapter, 1, 20, session.state.chapter));
      const floor = Math.round(clampNum(msg.floor, 0, 100, session.state.floor));
      const payload =
        msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload)
          ? (msg.payload as Record<string, unknown>)
          : {};

      const record: SyncedWorldEvent = {
        key: keyRaw,
        kind: kindRaw,
        chapter,
        floor,
        payload,
        actorId: session.playerId,
        ts: Date.now(),
      };
      this.recordHostWorldEvent(record);
      this.broadcastToGuests({ type: 'world:event', event: record }, session.playerId);
      this.callbacks.onWorldEvents([record]);
      return;
    }

    if (type === 'chat') {
      if (typeof msg.text !== 'string') return;
      const text = msg.text.replace(/[\r\n\t]/g, ' ').trim().slice(0, 140);
      if (!text) return;
      const chatMsg: MultiplayerChatMessage = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        playerId: session.playerId,
        name: session.state.name,
        classId: session.state.classId,
        text,
        ts: Date.now(),
      };
      this.pushChatMessage(chatMsg, true);
      this.broadcastToGuests({ type: 'chat', message: chatMsg });
      this.callbacks.onStateChange();
      return;
    }

    if (type === 'player:revive') {
      const targetPlayerId =
        typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId.trim().slice(0, 24) : '';
      if (!targetPlayerId || targetPlayerId === session.playerId) return;
      if (session.state.chapter !== 2 || session.state.phase !== 'exploring') return;

      if (targetPlayerId === 'host') {
        const hostState = this.buildHostSelfState();
        if (hostState.chapter === 2 && (hostState.phase === 'gameover' || hostState.phase === 'cutscene')) {
          this.callbacks.onRevivedByTeammate?.(session.state.name, 2);
        }
        return;
      }

      const targetSession = this.findGuestByPlayerId(targetPlayerId);
      if (
        targetSession &&
        targetSession.state.chapter === 2 &&
        (targetSession.state.phase === 'gameover' || targetSession.state.phase === 'cutscene')
      ) {
        try {
          targetSession.conn.send({
            type: 'player:revived',
            fromPlayerId: session.playerId,
            fromName: session.state.name,
            chapter: 2,
          });
        } catch {
          // ignore
        }
      }
      return;
    }

    if (type === 'creator:gift_coins') {
      this.processCreatorGift(session.playerId, session.state.name, msg, session.conn);
      return;
    }

    if (type === 'leave') {
      this.removeHostGuest(session.conn);
    }
  }

  private processCreatorGift(
    senderId: string,
    senderName: string,
    msg: Record<string, unknown>,
    senderConn?: DataConnection,
  ): void {
    const amount = Math.round(clampNum(msg.amount, 1, 999999, 500));
    const giftKind: CreatorGiftKind =
      msg.giftKind === 'tickets' || msg.giftKind === 'mega' ? msg.giftKind : 'coins';
    const rawTargetName =
      typeof msg.targetName === 'string'
        ? msg.targetName.replace(/[\r\n\t<>]/g, '').trim().slice(0, 24)
        : '';
    const targetPlayerId =
      typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId.trim().slice(0, 24) : '';

    const hostSelf = this.buildHostSelfState();
    const candidates: Array<{ id: string; state: RemotePlayerState; conn: DataConnection | null }> = [
      { id: 'host', state: hostSelf, conn: null },
    ];
    this.hostGuests.forEach((g) => {
      if (g.joined) {
        candidates.push({ id: g.playerId, state: g.state, conn: g.conn });
      }
    });

    const deliver = (
      entry: { id: string; state: RemotePlayerState; conn: DataConnection | null },
      targetAll: boolean,
    ) => {
      if (entry.id === 'host') {
        this.callbacks.onCreatorCoinGift?.(senderName, amount, targetAll, giftKind);
      } else if (entry.conn?.open) {
        try {
          entry.conn.send({
            type: 'creator:coin_gift',
            fromName: senderName,
            amount,
            giftKind,
            targetAll,
          });
        } catch {
          // ignore
        }
      }
    };

    const replyResult = (ok: boolean, targetName: string, matchedNames: string[]) => {
      const payload = {
        type: 'creator:gift_result',
        ok,
        targetName,
        matchedNames,
        amount,
        giftKind,
      };
      if (senderId === 'host') {
        this.callbacks.onCreatorGiftResult?.({
          ok,
          targetName,
          matchedNames,
          amount,
          giftKind,
        });
      } else if (senderConn?.open) {
        try {
          senderConn.send(payload);
        } catch {
          // ignore
        }
      }
    };

    if (rawTargetName) {
      const needle = rawTargetName.toLowerCase();
      const matchedNames: string[] = [];

      if (needle === 'all' || needle === '전체') {
        for (const c of candidates) {
          if (c.id === senderId) continue;
          matchedNames.push(c.state.name);
          deliver(c, true);
        }
      } else if (needle === 'me' || needle === '본인' || needle === '나') {
        const selfCandidate = candidates.find((c) => c.id === senderId);
        if (selfCandidate) {
          matchedNames.push(selfCandidate.state.name);
          deliver(selfCandidate, false);
        }
      } else {
        const exact = candidates.filter((c) => c.state.name.trim().toLowerCase() === needle);
        const partial = candidates.filter((c) => c.state.name.trim().toLowerCase().includes(needle));
        const finalMatches = exact.length > 0 ? exact : partial;
        for (const c of finalMatches) {
          matchedNames.push(c.state.name);
          deliver(c, false);
        }
      }

      replyResult(matchedNames.length > 0, rawTargetName, matchedNames);
      return;
    }

    if (targetPlayerId === 'ALL' || !targetPlayerId) {
      const matchedNames: string[] = [];
      for (const c of candidates) {
        if (c.id === senderId) continue;
        matchedNames.push(c.state.name);
        deliver(c, true);
      }
      replyResult(matchedNames.length > 0, '전체', matchedNames);
    } else if (targetPlayerId !== senderId) {
      const match = candidates.find((c) => c.id === targetPlayerId);
      if (match) {
        deliver(match, false);
        replyResult(true, match.state.name, [match.state.name]);
      } else {
        replyResult(false, targetPlayerId, []);
      }
    }
  }

  private removeHostGuest(conn: DataConnection): void {
    const session = this.hostGuests.get(conn);
    if (!session) return;
    this.hostGuests.delete(conn);
    try {
      conn.close();
    } catch {
      // ignore
    }
    if (session.joined) {
      this.peers.delete(session.playerId);
      this.markHudDirty();
      this.broadcastToGuests({ type: 'player:left', playerId: session.playerId });
      this.callbacks.onStateChange();
    }
  }

  private findGuestByPlayerId(pid: string): GuestSession | null {
    for (const session of this.hostGuests.values()) {
      if (session.joined && session.playerId === pid) return session;
    }
    return null;
  }

  private sanitizeIncomingPlayer(
    pid: string,
    msg: Record<string, unknown>,
    prev?: RemotePlayerState,
  ): RemotePlayerState {
    const ch = Math.round(clampNum(msg.chapter, 1, 20, prev?.chapter ?? 1)) as ChapterId;
    return {
      id: pid,
      name: sanitizeName(msg.name, pid),
      classId: coerceClassId(msg.classId),
      chapter: ch,
      floor: Math.round(clampNum(msg.floor, 0, 100, prev?.floor ?? 1)),
      phase: coercePhase(msg.phase),
      x: clampNum(msg.x, -400, 400, prev?.x ?? 0),
      y: clampNum(msg.y, -20, 100, prev?.y ?? 0),
      z: clampNum(msg.z, -400, 400, prev?.z ?? 5.4),
      yaw: clampNum(msg.yaw, -Math.PI * 4, Math.PI * 4, prev?.yaw ?? Math.PI),
      speed: clampNum(msg.speed, 0, 100, 0),
      cartMounted: Boolean(msg.cartMounted),
      cartDistanceKm: clampNum(msg.cartDistanceKm, 0, 100, 0),
      featuredBadgeId: coerceBadgeId(msg.featuredBadgeId),
      equippedItem: coerceEquippedItem(msg.equippedItem),
      creatorEvil: Boolean(msg.creatorEvil),
      updatedAt: Date.now(),
    };
  }

  private buildHostSelfState(): RemotePlayerState {
    const t = this.latestTransform;
    return {
      id: 'host',
      name: this.playerName,
      classId: t?.classId ?? 'rookie',
      chapter: t?.chapter ?? 1,
      floor: t?.floor ?? 1,
      phase: t?.phase ?? 'lobby',
      x: t ? Number(t.x.toFixed(3)) : 0,
      y: t ? Number(t.y.toFixed(3)) : 0,
      z: t ? Number(t.z.toFixed(3)) : 5.4,
      yaw: t ? Number(t.yaw.toFixed(3)) : Math.PI,
      speed: t ? Number(t.speed.toFixed(2)) : 0,
      cartMounted: t?.cartMounted ?? false,
      cartDistanceKm: t ? Number(t.cartDistanceKm.toFixed(2)) : 0,
      featuredBadgeId: t?.featuredBadgeId ?? null,
      equippedItem: t?.equippedItem ?? 'none',
      creatorEvil: Boolean(t?.creatorEvil),
      updatedAt: Date.now(),
    };
  }

  private recordHostWorldEvent(event: SyncedWorldEvent): void {
    const floorKey = getEventFloorKey(event.chapter, event.floor);
    let floorMap = this.hostEventsByFloor.get(floorKey);
    if (!floorMap) {
      floorMap = new Map();
      this.hostEventsByFloor.set(floorKey, floorMap);
    }
    if (floorMap.size >= 400 && !floorMap.has(event.key)) {
      const firstKey = floorMap.keys().next().value;
      if (typeof firstKey === 'string') floorMap.delete(firstKey);
    }
    floorMap.set(event.key, event);
  }

  private broadcastToGuests(data: unknown, excludePlayerId?: string): void {
    this.hostGuests.forEach((session) => {
      if (!session.joined) return;
      if (excludePlayerId && session.playerId === excludePlayerId) return;
      if (!session.conn.open) return;
      try {
        session.conn.send(data);
      } catch {
        // ignore
      }
    });
  }

  private openGuestPeer(roomCode: string): void {
    let peer: Peer;
    try {
      peer = new Peer(PEER_OPTIONS);
    } catch {
      this.connected = false;
      this.connecting = false;
      this.errorMessage = 'PeerJS 연결 초기화에 실패했습니다';
      this.callbacks.onStateChange();
      return;
    }
    this.peer = peer;

    this.clearJoinTimeout();
    this.joinTimeoutTimer = window.setTimeout(() => {
      if (this.disposed || this.peer !== peer || this.connected) return;
      this.teardownTransport(false);
      this.roomId = roomCode;
      this.errorMessage = `방 [${roomCode}] 연결 시간 초과 (방 코드를 확인하거나 모바일 데이터·다른 와이파이에서 재시도해 주세요)`;
      this.markHudDirty();
      this.callbacks.onStateChange();
    }, 15000);

    peer.on('open', () => {
      if (this.disposed || this.peer !== peer) return;
      this.reconnectAttempts = 0;
      this.clearReconnectTimer();
      if (this.guestConn) return;
      const conn = peer.connect(ROOM_PEER_PREFIX + roomCode, {
        reliable: true,
        serialization: 'json',
      });
      this.guestConn = conn;

      const pc = conn.peerConnection;
      if (pc) {
        pc.addEventListener('iceconnectionstatechange', () => {
          if (this.disposed || this.peer !== peer || this.guestConn !== conn) return;
          if (pc.iceConnectionState === 'failed') {
            this.clearJoinTimeout();
            this.teardownTransport(true);
            this.roomId = roomCode;
            this.errorMessage = '기기 간 P2P 네트워크 방화벽에 막혔습니다 (LTE/5G 또는 다른 와이파이로 시도해 주세요)';
            this.markHudDirty();
            this.callbacks.onStateChange();
          }
        });
      }

      conn.on('open', () => {
        if (this.disposed || this.peer !== peer || this.guestConn !== conn) return;
        this.clearJoinTimeout();
        this.connected = true;
        this.connecting = false;
        this.errorMessage = null;
        this.markHudDirty();
        this.sendGuestJoin(conn);
        this.callbacks.onStateChange();
      });

      conn.on('data', (raw) => {
        if (this.disposed || this.peer !== peer || this.guestConn !== conn) return;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
        this.handleGuestMessage(raw as Record<string, unknown>);
      });

      conn.on('close', () => {
        if (this.disposed || this.peer !== peer || this.guestConn !== conn) return;
        this.clearJoinTimeout();
        const wasConnected = this.connected;
        this.teardownTransport(true);
        this.roomId = roomCode;
        this.errorMessage = wasConnected
          ? '방장(호스트)과의 연결이 종료되었습니다'
          : `방 [${roomCode}]에 입장할 수 없습니다`;
        this.markHudDirty();
        this.callbacks.onStateChange();
      });

      conn.on('error', () => {
        if (this.disposed || this.peer !== peer || this.guestConn !== conn) return;
        this.clearJoinTimeout();
        this.teardownTransport(true);
        this.roomId = roomCode;
        this.errorMessage = `방 [${roomCode}] 연결 중 오류가 발생했습니다`;
        this.markHudDirty();
        this.callbacks.onStateChange();
      });
    });

    peer.on('disconnected', () => {
      if (this.disposed || this.peer !== peer || peer.destroyed) return;
      if (this.connected && this.guestConn?.open) {
        this.schedulePeerReconnect(peer);
      }
    });

    peer.on('error', (err) => {
      if (this.disposed || this.peer !== peer) return;
      const isTransientSignaling =
        err.type === 'network' ||
        err.type === 'socket-closed' ||
        err.type === 'socket-error' ||
        err.type === 'server-error' ||
        err.type === 'disconnected';
      if (this.connected && this.guestConn?.open && isTransientSignaling) {
        this.schedulePeerReconnect(peer);
        return;
      }
      this.clearJoinTimeout();
      this.teardownTransport(true);
      this.roomId = roomCode;
      if (err.type === 'peer-unavailable') {
        this.errorMessage = `방 코드 [${roomCode}] 방을 찾을 수 없습니다 (코드를 확인하세요)`;
      } else if (isTransientSignaling) {
        this.errorMessage = '시그널링 서버 연결이 끊어졌습니다. 잠시 후 다시 [방 들어가기]를 눌러 주세요.';
      } else {
        this.errorMessage = `연결 실패 (${err.type || 'network'})`;
      }
      this.markHudDirty();
      this.callbacks.onStateChange();
    });
  }

  private sendGuestJoin(conn: DataConnection): void {
    const t = this.latestTransform;
    conn.send({
      type: 'join',
      roomId: this.roomId,
      name: this.playerName,
      classId: t?.classId ?? 'rookie',
      chapter: t?.chapter ?? 1,
      floor: t?.floor ?? 1,
      phase: t?.phase ?? 'lobby',
      x: t?.x ?? 0,
      y: t?.y ?? 0,
      z: t?.z ?? 5.4,
      yaw: t?.yaw ?? Math.PI,
      speed: t?.speed ?? 0,
      cartMounted: t?.cartMounted ?? false,
      cartDistanceKm: t?.cartDistanceKm ?? 0,
      featuredBadgeId: t?.featuredBadgeId ?? null,
      equippedItem: t?.equippedItem ?? 'none',
      creatorEvil: Boolean(t?.creatorEvil),
      creatorToken: this.creatorToken,
    });
  }

  private handleGuestMessage(msg: Record<string, unknown>): void {
    const type = msg.type;
    if (type === 'welcome') {
      this.playerId = typeof msg.playerId === 'string' ? msg.playerId : null;
      if (typeof msg.roomId === 'string') {
        this.roomId = msg.roomId;
      }
      if (typeof msg.roomSeed === 'number' && Number.isFinite(msg.roomSeed)) {
        this.roomSeed = msg.roomSeed;
        this.callbacks.onRoomSeed?.(msg.roomSeed);
      }
      this.peers.clear();
      if (Array.isArray(msg.players)) {
        for (const rawP of msg.players) {
          if (!rawP || typeof rawP !== 'object') continue;
          const p = normalizeRemotePlayer(rawP as Record<string, unknown>);
          if (p.id && p.id !== this.playerId) {
            this.peers.set(p.id, p);
          }
        }
      }
      if (Array.isArray(msg.chat)) {
        this.chatMessages = msg.chat
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .map((c) => ({
            id: String(c.id ?? ''),
            playerId: String(c.playerId ?? ''),
            name: String(c.name ?? '벨보이'),
            classId: coerceClassId(c.classId),
            text: String(c.text ?? ''),
            ts: Number(c.ts) || Date.now(),
          }));
      }
      if (Array.isArray(msg.worldEvents) && msg.worldEvents.length > 0) {
        this.callbacks.onWorldEvents(msg.worldEvents as SyncedWorldEvent[]);
      }
      this.markHudDirty();
      this.callbacks.onStateChange();
      return;
    }

    if (type === 'player:joined' || type === 'player:moved') {
      const rawP = msg.player;
      if (!rawP || typeof rawP !== 'object') return;
      const p = normalizeRemotePlayer(rawP as Record<string, unknown>);
      if (p.id && p.id !== this.playerId) {
        const prev = this.peers.get(p.id);
        this.peers.set(p.id, p);
        if (
          type === 'player:joined' ||
          !prev ||
          prev.chapter !== p.chapter ||
          prev.floor !== p.floor ||
          prev.phase !== p.phase ||
          prev.classId !== p.classId ||
          prev.name !== p.name
        ) {
          this.markHudDirty();
        }
        if (type === 'player:joined') {
          this.callbacks.onStateChange();
        }
      }
      return;
    }

    if (type === 'player:left') {
      const pid = typeof msg.playerId === 'string' ? msg.playerId : '';
      if (pid && this.peers.delete(pid)) {
        this.markHudDirty();
        this.callbacks.onStateChange();
      }
      return;
    }

    if (type === 'world:event' && msg.event && typeof msg.event === 'object') {
      this.callbacks.onWorldEvents([msg.event as SyncedWorldEvent]);
      return;
    }

    if (type === 'world:snapshot' && Array.isArray(msg.worldEvents)) {
      this.callbacks.onWorldEvents(msg.worldEvents as SyncedWorldEvent[]);
      return;
    }

    if (type === 'chat' && msg.message && typeof msg.message === 'object') {
      const c = msg.message as Record<string, unknown>;
      const chatMsg: MultiplayerChatMessage = {
        id: String(c.id ?? ''),
        playerId: String(c.playerId ?? ''),
        name: String(c.name ?? '벨보이'),
        classId: coerceClassId(c.classId),
        text: String(c.text ?? ''),
        ts: Number(c.ts) || Date.now(),
      };
      this.pushChatMessage(chatMsg, chatMsg.playerId !== this.playerId);
      this.callbacks.onStateChange();
      return;
    }

    if (type === 'player:revived') {
      const fromName = typeof msg.fromName === 'string' ? msg.fromName : '동료';
      const ch = Math.round(Number(msg.chapter) || 2);
      this.callbacks.onRevivedByTeammate?.(fromName, ch);
      return;
    }

    if (type === 'creator:coin_gift') {
      const fromName = typeof msg.fromName === 'string' ? msg.fromName : '제작자';
      const amount = Math.max(1, Math.round(Number(msg.amount) || 0));
      const targetAll = Boolean(msg.targetAll);
      const giftKind: CreatorGiftKind =
        msg.giftKind === 'tickets' || msg.giftKind === 'mega' ? msg.giftKind : 'coins';
      if (amount > 0) {
        this.callbacks.onCreatorCoinGift?.(fromName, amount, targetAll, giftKind);
      }
      return;
    }

    if (type === 'creator:gift_result') {
      const ok = Boolean(msg.ok);
      const targetName = typeof msg.targetName === 'string' ? msg.targetName : '';
      const matchedNames = Array.isArray(msg.matchedNames)
        ? msg.matchedNames.map((n) => String(n))
        : [];
      const amount = Math.max(0, Math.round(Number(msg.amount) || 0));
      const giftKind: CreatorGiftKind =
        msg.giftKind === 'tickets' || msg.giftKind === 'mega' ? msg.giftKind : 'coins';
      this.callbacks.onCreatorGiftResult?.({
        ok,
        targetName,
        matchedNames,
        amount,
        giftKind,
      });
      return;
    }

    if (type === 'room:closed') {
      this.teardownTransport(true);
      this.errorMessage = '방장이 방을 닫았습니다';
      this.callbacks.onStateChange();
    }
  }

  private pushChatMessage(msg: MultiplayerChatMessage, notifyToast: boolean): void {
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 25) {
      this.chatMessages.shift();
    }
    this.markHudDirty();
    if (notifyToast) {
      this.callbacks.onChat(msg);
    }
  }

  private clearJoinTimeout(): void {
    if (this.joinTimeoutTimer !== null) {
      window.clearTimeout(this.joinTimeoutTimer);
      this.joinTimeoutTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private schedulePeerReconnect(peer: Peer): void {
    if (this.disposed || this.peer !== peer || peer.destroyed) return;
    if (this.reconnectTimer !== null || this.reconnectAttempts >= 6) return;
    const delayMs = Math.min(10000, Math.round(1200 * Math.pow(1.6, this.reconnectAttempts)));
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.disposed || this.peer !== peer || peer.destroyed) return;
      if (peer.disconnected) {
        try {
          peer.reconnect();
        } catch {
          // ignore
        }
      }
    }, delayMs);
  }

  private teardownTransport(resetRoomMeta: boolean): void {
    this.clearJoinTimeout();
    this.clearReconnectTimer();
    this.reconnectAttempts = 0;
    this.hostGuests.forEach((s) => {
      try {
        s.conn.close();
      } catch {
        // ignore
      }
    });
    this.hostGuests.clear();

    if (this.guestConn) {
      try {
        this.guestConn.close();
      } catch {
        // ignore
      }
      this.guestConn = null;
    }

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

    this.connected = false;
    this.connecting = false;
    this.peers.clear();
    if (resetRoomMeta) {
      this.isHost = false;
      this.playerId = null;
      this.roomSeed = null;
      this.roomId = '';
    }
    this.markHudDirty();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isHost) {
      this.broadcastToGuests({ type: 'room:closed' });
    }
    this.teardownTransport(true);
  }
}
