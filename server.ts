import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

interface PlayerState {
  id: string;
  name: string;
  classId: string;
  chapter: number;
  floor: number;
  phase: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  cartMounted: boolean;
  cartDistanceKm: number;
  featuredBadgeId: string | null;
  equippedItem: string;
  updatedAt: number;
}

interface WorldEventRecord {
  key: string;
  kind: string;
  chapter: number;
  floor: number;
  payload: Record<string, unknown>;
  actorId: string;
  ts: number;
}

interface ChatRecord {
  id: string;
  playerId: string;
  name: string;
  classId: string;
  text: string;
  ts: number;
}

interface RoomState {
  id: string;
  players: Map<string, { ws: WebSocket; state: PlayerState }>;
  eventsByFloor: Map<string, Map<string, WorldEventRecord>>;
  chat: ChatRecord[];
}

const VALID_CLASS_IDS = new Set([
  'rookie',
  'courier',
  'treasure_hunter',
  'shadow_stalker',
  'vip_chairman',
  'creator',
]);

const VALID_PHASES = new Set([
  'title',
  'lobby',
  'descending',
  'cutscene',
  'exploring',
  'paused',
  'gameover',
  'victory',
]);

const VALID_EVENT_KINDS = new Set([
  'door',
  'drawer',
  'loot',
  'coin',
  'breaker',
  'fuel',
  'gear',
]);

const VALID_BADGE_IDS = new Set([
  'hotel',
  'escape',
  'forest_signal',
  'blackout_breaker',
  'sky_ascent',
  'blizzard_survivor',
  'sewer_purifier',
  'core_escaped',
  'grand_conqueror',
  'cabinet_ghost',
  'treasure_key',
  'class_collector',
  'first_delivery',
  'floor_10',
  'floor_50',
  'floor_80',
  'rich_bellboy',
  'coin_tycoon',
  'class_master',
  'crucifix_exorcist',
  'field_medic',
  'phoenix_revive',
  'scanner_pro',
  'drawer_looter',
  'mutant_gourmet',
  'max_upgrade',
  'speed_driver',
  'coop_partner',
]);

const VALID_EQUIPPED_ITEMS = new Set(['none', 'crucifix', 'bandage']);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rooms = new Map<string, RoomState>();

function sanitizeRoomId(raw: unknown): string {
  if (typeof raw !== 'string') return 'HOTEL-1';
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'HOTEL-1';
}

function sanitizeName(raw: unknown, fallbackId: string): string {
  if (typeof raw !== 'string') return `벨보이-${fallbackId.slice(0, 4)}`;
  const cleaned = raw
    .replace(/[\r\n\t<>]/g, '')
    .trim()
    .slice(0, 18);
  return cleaned.length > 0 ? cleaned : `벨보이-${fallbackId.slice(0, 4)}`;
}

const CREATOR_PASSCODE = process.env.CREATOR_PASSCODE || 'ㅂㅎㄱㅅㅁ';
const validCreatorTokens = new Map<string, number>();

function verifyCreatorToken(raw: unknown): boolean {
  if (typeof raw !== 'string' || raw.length < 16 || raw.length > 128) return false;
  const issuedAt = validCreatorTokens.get(raw);
  if (!issuedAt) return false;
  if (Date.now() - issuedAt > 24 * 60 * 60 * 1000) {
    validCreatorTokens.delete(raw);
    return false;
  }
  return true;
}

function sanitizeClassId(raw: unknown, allowCreator: boolean): string {
  if (typeof raw === 'string' && VALID_CLASS_IDS.has(raw)) {
    if (raw === 'creator' && !allowCreator) {
      return 'rookie';
    }
    return raw;
  }
  return 'rookie';
}

function sanitizePhase(raw: unknown): string {
  if (typeof raw === 'string' && VALID_PHASES.has(raw)) {
    return raw;
  }
  return 'lobby';
}

function sanitizeBadgeId(raw: unknown): string | null {
  if (typeof raw === 'string' && VALID_BADGE_IDS.has(raw)) {
    return raw;
  }
  return null;
}

function sanitizeEquippedItem(raw: unknown): string {
  if (typeof raw === 'string' && VALID_EQUIPPED_ITEMS.has(raw)) {
    return raw;
  }
  return 'none';
}

function clampNum(raw: unknown, min: number, max: number, fallback = 0): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, raw));
}

function getOrCreateRoom(roomId: string): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      id: roomId,
      players: new Map(),
      eventsByFloor: new Map(),
      chat: [],
    };
    rooms.set(roomId, room);
  }
  return room;
}

function sendJson(ws: WebSocket, data: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function broadcastRoom(room: RoomState, data: unknown, excludeId?: string): void {
  const encoded = JSON.stringify(data);
  room.players.forEach((entry, pid) => {
    if (excludeId && pid === excludeId) return;
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(encoded);
    }
  });
}

function removePlayerFromRoom(playerId: string, roomId: string | null): void {
  if (!roomId) return;
  const room = rooms.get(roomId);
  if (!room) return;
  if (!room.players.has(playerId)) return;
  room.players.delete(playerId);
  broadcastRoom(room, { type: 'player:left', playerId });
  if (room.players.size === 0) {
    rooms.delete(roomId);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/rooms', (_req, res) => {
    const list: Array<{
      roomId: string;
      playerCount: number;
      players: Array<{ name: string; classId: string; chapter: number; floor: number }>;
    }> = [];
    rooms.forEach((room) => {
      if (room.players.size === 0) return;
      const players: Array<{ name: string; classId: string; chapter: number; floor: number }> = [];
      room.players.forEach(({ state }) => {
        players.push({
          name: state.name,
          classId: state.classId,
          chapter: state.chapter,
          floor: state.floor,
        });
      });
      list.push({
        roomId: room.id,
        playerCount: room.players.size,
        players,
      });
    });
    res.json({ rooms: list });
  });

  app.post('/api/creator-auth', (req, res) => {
    const code =
      req.body && typeof req.body.code === 'string' ? req.body.code.trim() : '';
    if (!code || code !== CREATOR_PASSCODE) {
      res.status(403).json({ ok: false });
      return;
    }
    const now = Date.now();
    validCreatorTokens.forEach((ts, tok) => {
      if (now - ts > 24 * 60 * 60 * 1000) validCreatorTokens.delete(tok);
    });
    if (validCreatorTokens.size > 200) {
      const oldest = validCreatorTokens.keys().next().value;
      if (typeof oldest === 'string') validCreatorTokens.delete(oldest);
    }
    const creatorToken = crypto.randomBytes(24).toString('hex');
    validCreatorTokens.set(creatorToken, now);
    res.json({ ok: true, creatorToken });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 8192,
  });

  const aliveSockets = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws) => {
    const playerId = crypto.randomUUID().slice(0, 12);
    let currentRoomId: string | null = null;
    let isCreatorSocket = false;
    aliveSockets.set(ws, true);

    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });

    ws.on('message', (rawBuf) => {
      aliveSockets.set(ws, true);
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(rawBuf.toString('utf8')) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (typeof type !== 'string') return;

      if (type === 'creator:auth') {
        if (verifyCreatorToken(msg.creatorToken)) {
          isCreatorSocket = true;
          sendJson(ws, { type: 'creator:verified', ok: true });
        } else {
          isCreatorSocket = false;
          sendJson(ws, { type: 'creator:verified', ok: false });
        }
        return;
      }

      if (type === 'join') {
        const nextRoomId = sanitizeRoomId(msg.roomId);
        if (currentRoomId && currentRoomId !== nextRoomId) {
          removePlayerFromRoom(playerId, currentRoomId);
        }
        if (verifyCreatorToken(msg.creatorToken)) {
          isCreatorSocket = true;
        }

        const room = getOrCreateRoom(nextRoomId);
        currentRoomId = nextRoomId;

        const state: PlayerState = {
          id: playerId,
          name: sanitizeName(msg.name, playerId),
          classId: sanitizeClassId(msg.classId, isCreatorSocket),
          chapter: Math.round(clampNum(msg.chapter, 1, 20, 1)),
          floor: Math.round(clampNum(msg.floor, 0, 100, 1)),
          phase: sanitizePhase(msg.phase),
          x: clampNum(msg.x, -400, 400, 0),
          y: clampNum(msg.y, -20, 100, 0),
          z: clampNum(msg.z, -400, 400, 5.4),
          yaw: clampNum(msg.yaw, -Math.PI * 4, Math.PI * 4, Math.PI),
          speed: clampNum(msg.speed, 0, 100, 0),
          cartMounted: Boolean(msg.cartMounted),
          cartDistanceKm: clampNum(msg.cartDistanceKm, 0, 100, 0),
          featuredBadgeId: sanitizeBadgeId(msg.featuredBadgeId),
          equippedItem: sanitizeEquippedItem(msg.equippedItem),
          updatedAt: Date.now(),
        };

        room.players.set(playerId, { ws, state });

        const playersSnapshot: PlayerState[] = [];
        room.players.forEach((entry) => {
          playersSnapshot.push(entry.state);
        });

        const floorKey = `${state.chapter}:${state.floor}`;
        const floorEvents = Array.from(room.eventsByFloor.get(floorKey)?.values() ?? []);

        sendJson(ws, {
          type: 'welcome',
          playerId,
          roomId: room.id,
          players: playersSnapshot,
          worldEvents: floorEvents,
          chat: room.chat,
        });

        broadcastRoom(room, { type: 'player:joined', player: state }, playerId);
        return;
      }

      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (!room) return;
      const entry = room.players.get(playerId);
      if (!entry) return;

      if (type === 'move') {
        const prevFloorKey = `${entry.state.chapter}:${entry.state.floor}`;
        entry.state = {
          id: playerId,
          name: sanitizeName(msg.name, playerId),
          classId: sanitizeClassId(msg.classId, isCreatorSocket),
          chapter: Math.round(clampNum(msg.chapter, 1, 20, entry.state.chapter)),
          floor: Math.round(clampNum(msg.floor, 0, 100, entry.state.floor)),
          phase: sanitizePhase(msg.phase),
          x: clampNum(msg.x, -400, 400, entry.state.x),
          y: clampNum(msg.y, -20, 100, entry.state.y),
          z: clampNum(msg.z, -400, 400, entry.state.z),
          yaw: clampNum(msg.yaw, -Math.PI * 4, Math.PI * 4, entry.state.yaw),
          speed: clampNum(msg.speed, 0, 100, 0),
          cartMounted: Boolean(msg.cartMounted),
          cartDistanceKm: clampNum(msg.cartDistanceKm, 0, 100, 0),
          featuredBadgeId: sanitizeBadgeId(msg.featuredBadgeId),
          equippedItem: sanitizeEquippedItem(msg.equippedItem),
          updatedAt: Date.now(),
        };
        broadcastRoom(room, { type: 'player:moved', player: entry.state }, playerId);

        const nextFloorKey = `${entry.state.chapter}:${entry.state.floor}`;
        if (nextFloorKey !== prevFloorKey) {
          const floorEvents = Array.from(room.eventsByFloor.get(nextFloorKey)?.values() ?? []);
          if (floorEvents.length > 0) {
            sendJson(ws, {
              type: 'world:snapshot',
              chapter: entry.state.chapter,
              floor: entry.state.floor,
              worldEvents: floorEvents,
            });
          }
        }
        return;
      }

      if (type === 'world:event') {
        const kind = typeof msg.kind === 'string' && VALID_EVENT_KINDS.has(msg.kind) ? msg.kind : null;
        const key =
          typeof msg.key === 'string' ? msg.key.trim().slice(0, 48) : '';
        if (!kind || !key) return;

        const chapter = Math.round(clampNum(msg.chapter, 1, 20, entry.state.chapter));
        const floor = Math.round(clampNum(msg.floor, 0, 100, entry.state.floor));
        const floorKey = `${chapter}:${floor}`;

        let floorMap = room.eventsByFloor.get(floorKey);
        if (!floorMap) {
          floorMap = new Map();
          room.eventsByFloor.set(floorKey, floorMap);
        }

        const rawPayload =
          msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload)
            ? (msg.payload as Record<string, unknown>)
            : {};

        // Cap stored events per floor to avoid unbounded memory
        if (floorMap.size >= 400 && !floorMap.has(key)) {
          const firstKey = floorMap.keys().next().value;
          if (typeof firstKey === 'string') floorMap.delete(firstKey);
        }

        const record: WorldEventRecord = {
          key,
          kind,
          chapter,
          floor,
          payload: rawPayload,
          actorId: playerId,
          ts: Date.now(),
        };
        floorMap.set(key, record);
        broadcastRoom(room, { type: 'world:event', event: record }, playerId);
        return;
      }

      if (type === 'chat') {
        if (typeof msg.text !== 'string') return;
        const text = msg.text.replace(/[\r\n\t]/g, ' ').trim().slice(0, 140);
        if (!text) return;

        const chatMsg: ChatRecord = {
          id: crypto.randomUUID().slice(0, 10),
          playerId,
          name: entry.state.name,
          classId: entry.state.classId,
          text,
          ts: Date.now(),
        };
        room.chat.push(chatMsg);
        if (room.chat.length > 25) {
          room.chat.shift();
        }
        broadcastRoom(room, { type: 'chat', message: chatMsg });
        return;
      }

      if (type === 'player:revive') {
        const targetPlayerId =
          typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId.trim().slice(0, 24) : '';
        if (!targetPlayerId || targetPlayerId === playerId) return;
        const targetEntry = room.players.get(targetPlayerId);
        if (
          targetEntry &&
          targetEntry.state.phase === 'gameover' &&
          targetEntry.state.chapter === 2 &&
          entry.state.chapter === 2 &&
          entry.state.phase === 'exploring'
        ) {
          sendJson(targetEntry.ws, {
            type: 'player:revived',
            fromPlayerId: playerId,
            fromName: entry.state.name,
            chapter: 2,
          });
        }
        return;
      }

      if (type === 'creator:gift_coins') {
        if (!isCreatorSocket) {
          sendJson(ws, {
            type: 'creator:gift_result',
            ok: false,
            targetName: '',
            matchedNames: [],
            amount: 0,
            giftKind: 'coins',
          });
          return;
        }
        const amount = Math.round(clampNum(msg.amount, 1, 999999, 500));
        const giftKind =
          msg.giftKind === 'tickets' || msg.giftKind === 'mega' ? msg.giftKind : 'coins';
        const rawTargetName =
          typeof msg.targetName === 'string'
            ? msg.targetName.replace(/[\r\n\t<>]/g, '').trim().slice(0, 24)
            : '';
        const targetPlayerId =
          typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId.trim().slice(0, 24) : '';
        const fromName = entry.state.name;

        if (rawTargetName) {
          const needle = rawTargetName.toLowerCase();
          const matchedNames: string[] = [];

          if (needle === 'all' || needle === '전체') {
            room.players.forEach((targetEntry, pid) => {
              if (pid === playerId) return;
              matchedNames.push(targetEntry.state.name);
              sendJson(targetEntry.ws, {
                type: 'creator:coin_gift',
                fromName,
                amount,
                giftKind,
                targetAll: true,
              });
            });
          } else if (needle === 'me' || needle === '본인' || needle === '나') {
            matchedNames.push(entry.state.name);
            sendJson(ws, {
              type: 'creator:coin_gift',
              fromName,
              amount,
              giftKind,
              targetAll: false,
            });
          } else {
            const exactMatches: Array<{ ws: WebSocket; state: PlayerState }> = [];
            const partialMatches: Array<{ ws: WebSocket; state: PlayerState }> = [];
            rooms.forEach((r) => {
              r.players.forEach((pEntry) => {
                const pNameLower = pEntry.state.name.trim().toLowerCase();
                if (pNameLower === needle) {
                  exactMatches.push(pEntry);
                } else if (pNameLower.includes(needle)) {
                  partialMatches.push(pEntry);
                }
              });
            });
            const finalMatches = exactMatches.length > 0 ? exactMatches : partialMatches;
            for (const targetEntry of finalMatches) {
              matchedNames.push(targetEntry.state.name);
              sendJson(targetEntry.ws, {
                type: 'creator:coin_gift',
                fromName,
                amount,
                giftKind,
                targetAll: false,
              });
            }
          }

          sendJson(ws, {
            type: 'creator:gift_result',
            ok: matchedNames.length > 0,
            targetName: rawTargetName,
            matchedNames,
            amount,
            giftKind,
          });
          return;
        }

        if (targetPlayerId === 'ALL' || !targetPlayerId) {
          const matchedNames: string[] = [];
          room.players.forEach((targetEntry, pid) => {
            if (pid === playerId) return;
            matchedNames.push(targetEntry.state.name);
          });
          broadcastRoom(
            room,
            {
              type: 'creator:coin_gift',
              fromName,
              amount,
              giftKind,
              targetAll: true,
            },
            playerId,
          );
          sendJson(ws, {
            type: 'creator:gift_result',
            ok: matchedNames.length > 0,
            targetName: '전체',
            matchedNames,
            amount,
            giftKind,
          });
        } else if (targetPlayerId !== playerId) {
          const targetEntry = room.players.get(targetPlayerId);
          if (targetEntry) {
            sendJson(targetEntry.ws, {
              type: 'creator:coin_gift',
              fromName,
              amount,
              giftKind,
              targetAll: false,
            });
          }
          sendJson(ws, {
            type: 'creator:gift_result',
            ok: Boolean(targetEntry),
            targetName: targetEntry?.state.name ?? targetPlayerId,
            matchedNames: targetEntry ? [targetEntry.state.name] : [],
            amount,
            giftKind,
          });
        }
        return;
      }

      if (type === 'leave') {
        removePlayerFromRoom(playerId, currentRoomId);
        currentRoomId = null;
      }
    });

    ws.on('close', () => {
      removePlayerFromRoom(playerId, currentRoomId);
      currentRoomId = null;
    });

    ws.on('error', () => {
      removePlayerFromRoom(playerId, currentRoomId);
      currentRoomId = null;
    });
  });

  const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((client) => {
      if (aliveSockets.get(client) === false) {
        client.terminate();
        return;
      }
      aliveSockets.set(client, false);
      client.ping();
    });
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production';
  let viteClose: (() => Promise<void>) | null = null;
  if (!isProd) {
    let viteMiddleware:
      | ((req: express.Request, res: express.Response, next: express.NextFunction) => void)
      | null = null;
    const viteReadyPromise = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, watch: null },
        appType: 'spa',
      });
      viteClose = () => vite.close();
      viteMiddleware = vite.middlewares;
    })();
    viteReadyPromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
      process.exit(1);
    });

    app.use(async (req, res, next) => {
      try {
        if (!viteMiddleware) {
          await viteReadyPromise;
        }
        if (viteMiddleware) {
          viteMiddleware(req, res, next);
        } else {
          next();
        }
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const cliArgs = process.argv.slice(2);
  let cliPort: number | undefined;
  let cliHost: string | undefined;
  for (let i = 0; i < cliArgs.length; i++) {
    const arg = cliArgs[i];
    if (arg === '--port' && cliArgs[i + 1]) {
      const parsed = Number(cliArgs[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) cliPort = parsed;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isFinite(parsed) && parsed > 0) cliPort = parsed;
    } else if (arg === '--host' && cliArgs[i + 1]) {
      cliHost = cliArgs[i + 1];
    } else if (arg.startsWith('--host=')) {
      cliHost = arg.slice('--host='.length);
    }
  }

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const fallbackPort = Number(process.env.DEFAULT_APP_PORT || 3000);
  const resolvedEnvPort =
    Number.isFinite(envPort) && envPort > 0 && (isProd || !nginxPort || envPort !== nginxPort)
      ? envPort
      : fallbackPort;
  const port = cliPort ?? resolvedEnvPort;
  const host = cliHost && cliHost !== 'true' ? cliHost : '0.0.0.0';

  const shutdown = () => {
    clearInterval(heartbeatInterval);
    wss.close();
    void viteClose?.().catch(() => {});
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  server.listen(port, host, () => {
    console.log(`Deep Shaft server listening on http://${host}:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
