/**
 * TOUGE COCKPIT MOBILE - Server-Free WebRTC P2P Multiplayer Client (PeerJS + UDP DataChannel).
 * Zero backend server required! Host any static host (GitHub Pages / Cloudflare Pages / Netlify).
 *
 * Dual DataChannel Architecture per Guest <-> Host:
 *   - 'ctrl'  (reliable: true)  : Room join/leave, ready, course, countdown, trafficSeed, finish, results, ping
 *   - 'state' (reliable: false) : 25Hz low-latency UDP car position/velocity/yaw/drift telemetry
 */

const ROOM_PREFIX = 'tcm-room-v1-';
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const COUNTDOWN_SEC = 3;
const STORAGE_KEY_TURN = 'touge_cockpit_turn_v1';
const MAX_RECONNECT_ATTEMPTS = 5;
const GUEST_CONNECT_TIMEOUT_MS = 10000;

const DEFAULT_STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.relay.metered.ca:80' },
];

const DEFAULT_TURN_SERVERS = [
  {
    urls: [
      'turn:global.relay.metered.ca:80',
      'turn:global.relay.metered.ca:80?transport=tcp',
      'turn:global.relay.metered.ca:443',
      'turns:global.relay.metered.ca:443?transport=tcp',
    ],
    username: 'af24760d62a5dd0456f75dc7',
    credential: '0I8Z2PGzmXZ95fs0',
  },
];

function loadCustomTurnServers() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TURN);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.filter((s) => s && typeof s === 'object' && s.urls);
  } catch {
    return [];
  }
}

function buildPeerOptions() {
  const customTurn = loadCustomTurnServers();
  return {
    debug: 0,
    pingInterval: 5000,
    config: {
      iceCandidatePoolSize: 6,
      iceServers: [...DEFAULT_STUN_SERVERS, ...DEFAULT_TURN_SERVERS, ...customTurn],
    },
  };
}

function formatPeerError(err, isHost, code = '') {
  const type = err?.type || 'unknown';
  switch (type) {
    case 'unavailable-id':
      return 'ルームコードが重複しました。もう一度「作成」を押してください。';
    case 'peer-unavailable':
      return code
        ? `ルーム「${code}」が見つかりません。コードとホストの画面が開いているか確認してください。`
        : '相手との接続が見つかりませんでした。';
    case 'network':
    case 'socket-error':
    case 'socket-closed':
      return '中継サーバーとの通信が切れました。Wi-Fiや電波を確認して再試行してください。';
    case 'server-error':
      return 'PeerJS中継サーバーが一時的に混雑しています。少し待ってから再試行してください。';
    case 'webrtc':
      return '直接通信(WebRTC)に失敗しました。同じWi-Fiにするか、TURN設定を試してください。';
    case 'browser-incompatible':
    case 'ssl-unavailable':
      return 'このブラウザはP2P通信に未対応です。Safari または Chrome で開いてください。';
    default:
      return isHost ? `P2Pホスト接続エラー: ${type}` : `P2P接続エラー: ${type}`;
  }
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function randomRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

function randomId() {
  return Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 6);
}

export class NetworkClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.connected = false;
    this.myId = randomId();
    this.pingMs = null;
    this.room = null;
    this.profile = { name: 'DRIVER', carId: 'trueno86', color: '#f2f3f5' };

    this.role = null; // null | 'host' | 'guest'
    this.peer = null;
    this.hostRoom = null;
    this.guestConns = new Map(); // guestPeerId -> { id, ctrl, state, lastSeen }
    this.hostCtrlConn = null;
    this.hostStateConn = null;

    this.remoteBuffers = new Map(); // playerId -> [{ recvAt, state }]
    this.interpDelayMs = 70;
    this.maxExtrapMs = 180;

    this.pingTimer = null;
    this.staleCheckTimer = null;
    this.countdownTimer = null;
    this._reconnectTimer = null;
    this._hostRetryTimer = null;
    this._guestConnectTimer = null;
    this._reconnectAttempts = 0;
    this._intentionallyClosing = false;

    this._bindVisibilityReconnect();
  }

  _bindVisibilityReconnect() {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (this._intentionallyClosing || !this.peer) return;
      if (this.peer.disconnected && !this.peer.destroyed) {
        this._scheduleReconnect(this.peer, this.role === 'host');
      }
    });
  }

  setTurnServers(servers) {
    try {
      if (!servers || (Array.isArray(servers) && servers.length === 0)) {
        localStorage.removeItem(STORAGE_KEY_TURN);
      } else {
        localStorage.setItem(STORAGE_KEY_TURN, JSON.stringify(servers));
      }
      return true;
    } catch {
      return false;
    }
  }

  getTurnServers() {
    return loadCustomTurnServers();
  }

  _scheduleReconnect(peer, isHost) {
    if (this._intentionallyClosing || this.peer !== peer || peer.destroyed) return;
    if (this._reconnectTimer) return;
    if (this._reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.connected = false;
      this.handlers.onConnectionChange?.(false);
      this.handlers.onError?.(
        isHost
          ? '中継サーバーへの再接続に失敗しました。ページを再読み込みしてルームを作成し直してください。'
          : '中継サーバーへの再接続に失敗しました。もう一度参加してください。',
      );
      return;
    }
    this._reconnectAttempts += 1;
    const delayMs = Math.min(12000, 1000 * Math.pow(2, this._reconnectAttempts - 1));
    this.handlers.onConnectionChange?.(false);
    this.handlers.onError?.(`通信が切れました。自動再接続中... (${this._reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`);
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      if (this._intentionallyClosing || this.peer !== peer || peer.destroyed) return;
      try {
        if (peer.disconnected) peer.reconnect();
      } catch {}
    }, delayMs);
  }

  connect(profile = null) {
    if (profile) this.profile = { ...this.profile, ...profile };
    if (typeof window.Peer === 'undefined') {
      this.connected = false;
      this.handlers.onConnectionChange?.(false);
      this.handlers.onError?.('PeerJS の読み込みに失敗しました。インターネット接続を確認してください。');
      return;
    }
    this.connected = true;
    this.handlers.onConnectionChange?.(true);
    this.handlers.onWelcome?.({
      id: this.myId,
      name: this.profile.name,
      carId: this.profile.carId,
      color: this.profile.color,
    });
  }

  _destroyPeer() {
    this._intentionallyClosing = true;
    this._stopTimers();
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    if (this._hostRetryTimer) {
      clearTimeout(this._hostRetryTimer);
      this._hostRetryTimer = null;
    }
    if (this._guestConnectTimer) {
      clearTimeout(this._guestConnectTimer);
      this._guestConnectTimer = null;
    }
    if (this.countdownTimer) {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
    this._reconnectAttempts = 0;
    try { this.hostCtrlConn?.close(); } catch {}
    try { this.hostStateConn?.close(); } catch {}
    for (const entry of this.guestConns.values()) {
      try { entry.ctrl?.close(); } catch {}
      try { entry.state?.close(); } catch {}
    }
    this.guestConns.clear();
    this.hostCtrlConn = null;
    this.hostStateConn = null;
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    this.role = null;
    this.hostRoom = null;
    this.room = null;
    this.pingMs = null;
    this.remoteBuffers.clear();
  }

  _stopTimers() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.staleCheckTimer) {
      clearInterval(this.staleCheckTimer);
      this.staleCheckTimer = null;
    }
  }

  _pushRemoteState(playerId, state) {
    if (!playerId || !state || playerId === this.myId) return;
    const now = performance.now();
    let buf = this.remoteBuffers.get(playerId);
    if (!buf) {
      buf = [];
      this.remoteBuffers.set(playerId, buf);
    }
    buf.push({ recvAt: now, state });
    if (buf.length > 24) buf.shift();
  }

  listRooms() {
    // Server-free P2P mode uses room code or invite URL directly.
    this.handlers.onRoomsList?.([]);
    return true;
  }

  // ===== HOST MODE =====
  createRoom(roomName, profile, courseId = 'akina', attempt = 0) {
    if (profile) this.profile = { ...this.profile, ...profile };
    if (typeof window.Peer === 'undefined') {
      this.handlers.onError?.('PeerJS が利用できません。ネット接続を確認してください。');
      return false;
    }

    this._destroyPeer();
    this._intentionallyClosing = false;
    this.role = 'host';
    const code = randomRoomCode();
    const peerId = ROOM_PREFIX + code;
    const safeRoomName = (roomName && roomName.trim())
      ? roomName.trim().slice(0, 24)
      : `${this.profile.name} のP2Pルーム`;

    const peer = new window.Peer(peerId, buildPeerOptions());
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer) return;
      this._reconnectAttempts = 0;
      if (this._reconnectTimer) {
        clearTimeout(this._reconnectTimer);
        this._reconnectTimer = null;
      }
      this.myId = peerId;
      this.connected = true;
      this.handlers.onConnectionChange?.(true);

      this.hostRoom = {
        code,
        name: safeRoomName,
        hostId: this.myId,
        courseId: courseId || 'akina',
        trafficSeed: 0,
        status: 'lobby',
        maxPlayers: 8,
        raceStartTs: null,
        results: [],
        players: [{
          id: this.myId,
          name: this.profile.name,
          carId: this.profile.carId,
          color: this.profile.color,
          ready: true,
          finished: false,
          finishTime: null,
          progress: 0,
          slot: 0,
        }],
      };
      this.room = this._cloneHostRoom();
      this.handlers.onRoomState?.(this.room);

      // Clean up disconnected guests cleanly after 12s inactivity
      this.staleCheckTimer = setInterval(() => {
        if (!this.hostRoom) return;
        const now = Date.now();
        let changed = false;
        for (const [gid, entry] of this.guestConns.entries()) {
          if (now - entry.lastSeen > 12000) {
            try { entry.ctrl?.close(); } catch {}
            try { entry.state?.close(); } catch {}
            this.guestConns.delete(gid);
            this.remoteBuffers.delete(gid);
            this.hostRoom.players = this.hostRoom.players.filter((p) => p.id !== gid);
            changed = true;
          }
        }
        if (changed) {
          this._reassignSlots();
          this._hostBroadcastRoomState();
        }
      }, 4000);
    });

    peer.on('connection', (conn) => this._hostAttachConnection(conn));

    peer.on('disconnected', () => {
      this._scheduleReconnect(peer, true);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      const errType = err?.type || 'unknown';
      if (errType === 'unavailable-id' && attempt < 5) {
        this.createRoom(roomName, profile, courseId, attempt + 1);
        return;
      }
      const isTransient = ['network', 'server-error', 'socket-error', 'socket-closed'].includes(errType);
      if (isTransient && !this.hostRoom && attempt < 3) {
        const delayMs = 1500 * (attempt + 1);
        this.handlers.onError?.(`ホスト接続を再試行中... (${attempt + 1}/3)`);
        this._hostRetryTimer = setTimeout(() => {
          this._hostRetryTimer = null;
          if (!this._intentionallyClosing && this.peer === peer && !this.hostRoom) {
            this.createRoom(roomName, profile, courseId, attempt + 1);
          }
        }, delayMs);
        return;
      }
      this.handlers.onError?.(formatPeerError(err, true));
    });

    return true;
  }

  _hostAttachConnection(conn) {
    const guestId = conn.peer;
    let entry = this.guestConns.get(guestId);
    if (!entry) {
      entry = { id: guestId, ctrl: null, state: null, lastSeen: Date.now() };
      this.guestConns.set(guestId, entry);
    }

    if (conn.label === 'state') {
      entry.state = conn;
      conn.on('data', (msg) => {
        entry.lastSeen = Date.now();
        if (!msg || msg.type !== 'state' || !msg.state) return;
        const p = this.hostRoom?.players.find((pl) => pl.id === guestId);
        if (p && typeof msg.state.p === 'number') {
          p.progress = Math.max(0, Math.min(1, msg.state.p));
        }
        this._pushRemoteState(guestId, msg.state);
        // Relay UDP telemetry to all other guests
        this._hostRelayState(guestId, { type: 'peer_state', id: guestId, t: Date.now(), state: msg.state });
      });
    } else {
      entry.ctrl = conn;
      conn.on('data', (msg) => {
        entry.lastSeen = Date.now();
        if (msg && typeof msg === 'object') this._hostHandleCtrl(guestId, conn, msg);
      });
      conn.on('close', () => {
        this.guestConns.delete(guestId);
        this.remoteBuffers.delete(guestId);
        if (this.hostRoom) {
          this.hostRoom.players = this.hostRoom.players.filter((p) => p.id !== guestId);
          this._reassignSlots();
          this._hostBroadcastRoomState();
          this._hostMaybeFinishRoom();
        }
      });
    }
  }

  _hostHandleCtrl(guestId, conn, msg) {
    if (!this.hostRoom) return;
    const t = msg.type;

    if (t === 'ping') {
      this._safeSend(conn, { type: 'pong', ts: msg.ts });
      return;
    }

    if (t === 'join_req') {
      if (this.hostRoom.players.length >= this.hostRoom.maxPlayers) {
        this._safeSend(conn, { type: 'error', message: 'ルームが満員です。' });
        return;
      }
      if (this.hostRoom.status === 'countdown' || this.hostRoom.status === 'racing') {
        this._safeSend(conn, { type: 'error', message: 'このルームは現在レース中です。' });
        return;
      }
      const existing = this.hostRoom.players.find((p) => p.id === guestId);
      if (!existing) {
        this.hostRoom.players.push({
          id: guestId,
          name: String(msg.name || 'DRIVER').slice(0, 16),
          carId: msg.carId || 'trueno86',
          color: msg.color || '#f2f3f5',
          ready: false,
          finished: false,
          finishTime: null,
          progress: 0,
          slot: this.hostRoom.players.length,
        });
      }
      this._hostBroadcastRoomState();
      return;
    }

    const player = this.hostRoom.players.find((p) => p.id === guestId);
    if (!player) return;

    if (t === 'update_profile') {
      if (typeof msg.name === 'string') player.name = msg.name.slice(0, 16) || player.name;
      if (msg.carId) player.carId = msg.carId;
      if (msg.color) player.color = msg.color;
      this._hostBroadcastRoomState();
      return;
    }

    if (t === 'set_ready') {
      if (this.hostRoom.status !== 'lobby') return;
      player.ready = Boolean(msg.ready);
      this._hostBroadcastRoomState();
      return;
    }

    if (t === 'finish') {
      if (this.hostRoom.status !== 'racing' && this.hostRoom.status !== 'finished') return;
      if (!player.finished) {
        player.finished = true;
        player.progress = 1;
        player.finishTime = Number.isFinite(msg.time) ? Math.round(msg.time * 1000) / 1000 : 0;
        const results = this._hostBuildResults();
        this.hostRoom.results = results;
        const allFinished = this.hostRoom.players.every((p) => p.finished);
        const resMsg = { type: 'race_results', results, allFinished };
        this._hostBroadcastCtrl(resMsg);
        this.handlers.onRaceResults?.(results, allFinished);
        this._hostBroadcastRoomState();
        this._hostMaybeFinishRoom();
      }
    }
  }

  _reassignSlots() {
    if (!this.hostRoom) return;
    this.hostRoom.players.forEach((p, idx) => { p.slot = idx; });
  }

  _cloneHostRoom() {
    return this.hostRoom ? JSON.parse(JSON.stringify(this.hostRoom)) : null;
  }

  _safeSend(conn, obj) {
    if (conn && conn.open) {
      try { conn.send(obj); } catch {}
    }
  }

  _hostBroadcastCtrl(obj, excludeId = null) {
    for (const [gid, entry] of this.guestConns.entries()) {
      if (gid === excludeId) continue;
      this._safeSend(entry.ctrl, obj);
    }
  }

  _hostRelayState(excludeId, obj) {
    for (const [gid, entry] of this.guestConns.entries()) {
      if (gid === excludeId) continue;
      this._safeSend(entry.state || entry.ctrl, obj);
    }
  }

  _hostBroadcastRoomState() {
    if (!this.hostRoom) return;
    this.room = this._cloneHostRoom();
    this._hostBroadcastCtrl({ type: 'room_state', room: this.room });
    this.handlers.onRoomState?.(this.room);
  }

  _hostBuildResults() {
    const entries = this.hostRoom.players.map((p) => ({
      id: p.id,
      name: p.name,
      carId: p.carId,
      color: p.color,
      finished: p.finished,
      finishTime: p.finishTime,
      progress: Math.round((p.progress || 0) * 10000) / 10000,
    }));
    entries.sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished) return (a.finishTime || 1e9) - (b.finishTime || 1e9);
      return b.progress - a.progress;
    });
    const first = entries[0]?.finished ? entries[0].finishTime : null;
    entries.forEach((e, idx) => {
      e.rank = idx + 1;
      e.gap = (e.finished && first != null && e.finishTime != null)
        ? Math.round((e.finishTime - first) * 1000) / 1000
        : null;
    });
    return entries;
  }

  _hostMaybeFinishRoom() {
    if (!this.hostRoom || this.hostRoom.status !== 'racing') return;
    if (this.hostRoom.players.length > 0 && this.hostRoom.players.every((p) => p.finished)) {
      this.hostRoom.status = 'finished';
      this.hostRoom.results = this._hostBuildResults();
      this._hostBroadcastRoomState();
    }
  }

  // ===== GUEST MODE =====
  joinRoom(code, profile) {
    if (profile) this.profile = { ...this.profile, ...profile };
    const cleanCode = String(code || '').trim().toUpperCase();
    if (cleanCode.length !== 4) {
      this.handlers.onError?.('4文字のルームコードを入力してください。');
      return false;
    }
    if (typeof window.Peer === 'undefined') {
      this.handlers.onError?.('PeerJS が利用できません。ネット接続を確認してください。');
      return false;
    }

    this._destroyPeer();
    this._intentionallyClosing = false;
    this.role = 'guest';
    const hostPeerId = ROOM_PREFIX + cleanCode;
    const peer = new window.Peer(undefined, buildPeerOptions());
    this.peer = peer;

    peer.on('open', (myPeerId) => {
      if (this.peer !== peer) return;
      this._reconnectAttempts = 0;
      if (this._reconnectTimer) {
        clearTimeout(this._reconnectTimer);
        this._reconnectTimer = null;
      }
      this.myId = myPeerId;
      this.connected = true;
      this.handlers.onConnectionChange?.(true);

      const ctrlConn = peer.connect(hostPeerId, { label: 'ctrl', reliable: true });
      const stateConn = peer.connect(hostPeerId, { label: 'state', reliable: false });
      this.hostCtrlConn = ctrlConn;
      this.hostStateConn = stateConn;

      if (this._guestConnectTimer) clearTimeout(this._guestConnectTimer);
      this._guestConnectTimer = setTimeout(() => {
        this._guestConnectTimer = null;
        if (this.peer === peer && this.role === 'guest' && !ctrlConn.open) {
          this.handlers.onError?.('接続がタイムアウトしました。同じWi-Fiにするか、TURN設定を確認してください。');
        }
      }, GUEST_CONNECT_TIMEOUT_MS);

      ctrlConn.on('open', () => {
        if (this._guestConnectTimer) {
          clearTimeout(this._guestConnectTimer);
          this._guestConnectTimer = null;
        }
        this.connected = true;
        this.handlers.onConnectionChange?.(true);
        this._safeSend(ctrlConn, {
          type: 'join_req',
          name: this.profile.name,
          carId: this.profile.carId,
          color: this.profile.color,
        });
        this._startGuestPing();
      });

      ctrlConn.on('error', (connErr) => {
        if (this.peer !== peer) return;
        this.handlers.onError?.(formatPeerError(connErr, false, cleanCode));
      });

      stateConn.on('error', () => {
        // State channel gracefully falls back to reliable ctrl channel when unavailable.
      });

      ctrlConn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        const t = msg.type;
        if (t === 'pong' && typeof msg.ts === 'number') {
          this.pingMs = Math.max(1, Math.round(performance.now() - msg.ts));
          this.interpDelayMs = Math.max(65, Math.min(155, Math.round(this.pingMs * 0.65 + 45)));
          this.handlers.onPing?.(this.pingMs);
        } else if (t === 'room_state') {
          this.room = msg.room || null;
          this.handlers.onRoomState?.(this.room);
        } else if (t === 'countdown') {
          this.remoteBuffers.clear();
          this.handlers.onCountdown?.(msg);
        } else if (t === 'race_go') {
          this.handlers.onRaceGo?.(msg);
        } else if (t === 'race_results') {
          this.handlers.onRaceResults?.(msg.results || [], Boolean(msg.allFinished));
        } else if (t === 'error') {
          this.handlers.onError?.(msg.message || '接続エラー');
        }
      });

      ctrlConn.on('close', () => {
        this._stopTimers();
        this.handlers.onError?.('ホストとの接続が切れました。');
      });

      stateConn.on('data', (msg) => {
        if (msg && msg.type === 'peer_state') {
          this._pushRemoteState(msg.id, msg.state);
        }
      });
    });

    peer.on('disconnected', () => {
      this._scheduleReconnect(peer, false);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      if (this._guestConnectTimer) {
        clearTimeout(this._guestConnectTimer);
        this._guestConnectTimer = null;
      }
      this.handlers.onError?.(formatPeerError(err, false, cleanCode));
    });

    return true;
  }

  _startGuestPing() {
    this._stopTimers();
    const sendPing = () => {
      this._safeSend(this.hostCtrlConn, { type: 'ping', ts: performance.now() });
    };
    sendPing();
    this.pingTimer = setInterval(sendPing, 3000);
  }

  // ===== SHARED PUBLIC API =====
  leaveRoom() {
    this._destroyPeer();
    this.connected = typeof window.Peer !== 'undefined';
    this.handlers.onRoomsList?.([]);
    return true;
  }

  updateProfile(profile) {
    this.profile = { ...this.profile, ...profile };
    if (this.role === 'host' && this.hostRoom) {
      const me = this.hostRoom.players.find((p) => p.id === this.myId);
      if (me) {
        me.name = this.profile.name;
        me.carId = this.profile.carId;
        me.color = this.profile.color;
        this._hostBroadcastRoomState();
      }
    } else if (this.role === 'guest') {
      this._safeSend(this.hostCtrlConn, {
        type: 'update_profile',
        name: this.profile.name,
        carId: this.profile.carId,
        color: this.profile.color,
      });
    }
    return true;
  }

  setReady(ready) {
    if (this.role === 'guest') {
      this._safeSend(this.hostCtrlConn, { type: 'set_ready', ready: Boolean(ready) });
    }
    return true;
  }

  setCourse(courseId) {
    if (this.role === 'host' && this.hostRoom && (this.hostRoom.status === 'lobby' || this.hostRoom.status === 'finished')) {
      this.hostRoom.courseId = courseId;
      this._hostBroadcastRoomState();
    }
    return true;
  }

  startRace() {
    if (this.role !== 'host' || !this.hostRoom) return false;
    if (this.countdownTimer) clearTimeout(this.countdownTimer);

    this.hostRoom.status = 'countdown';
    this.hostRoom.results = [];
    this.hostRoom.trafficSeed = 100000 + Math.floor(Math.random() * 899999);
    const grid = this.hostRoom.players.map((p, idx) => {
      p.slot = idx;
      p.finished = false;
      p.finishTime = null;
      p.progress = 0;
      return { id: p.id, slot: idx };
    });

    const cdMsg = {
      type: 'countdown',
      courseId: this.hostRoom.courseId,
      trafficSeed: this.hostRoom.trafficSeed,
      countdownSec: COUNTDOWN_SEC,
      grid,
      startAt: Date.now() + COUNTDOWN_SEC * 1000,
    };
    this.remoteBuffers.clear();
    this._hostBroadcastCtrl(cdMsg);
    this._hostBroadcastRoomState();
    this.handlers.onCountdown?.(cdMsg);

    this.countdownTimer = setTimeout(() => {
      if (!this.hostRoom || this.hostRoom.status !== 'countdown') return;
      this.hostRoom.status = 'racing';
      this.hostRoom.raceStartTs = Date.now();
      const goMsg = { type: 'race_go', raceStartTs: this.hostRoom.raceStartTs };
      this._hostBroadcastCtrl(goMsg);
      this._hostBroadcastRoomState();
      this.handlers.onRaceGo?.(goMsg);
    }, COUNTDOWN_SEC * 1000);
    return true;
  }

  sendState(snapshot) {
    if (this.role === 'host') {
      const me = this.hostRoom?.players.find((p) => p.id === this.myId);
      if (me && typeof snapshot.p === 'number') me.progress = snapshot.p;
      this._hostRelayState(this.myId, { type: 'peer_state', id: this.myId, t: Date.now(), state: snapshot });
    } else if (this.role === 'guest') {
      this._safeSend(this.hostStateConn || this.hostCtrlConn, { type: 'state', t: Date.now(), state: snapshot });
    }
    return true;
  }

  sendFinish(finishTime) {
    if (this.role === 'host' && this.hostRoom) {
      const me = this.hostRoom.players.find((p) => p.id === this.myId);
      if (me && !me.finished) {
        me.finished = true;
        me.progress = 1;
        me.finishTime = Math.round(finishTime * 1000) / 1000;
        const results = this._hostBuildResults();
        this.hostRoom.results = results;
        const allFinished = this.hostRoom.players.every((p) => p.finished);
        this._hostBroadcastCtrl({ type: 'race_results', results, allFinished });
        this.handlers.onRaceResults?.(results, allFinished);
        this._hostBroadcastRoomState();
        this._hostMaybeFinishRoom();
      }
    } else if (this.role === 'guest') {
      this._safeSend(this.hostCtrlConn, { type: 'finish', time: finishTime });
    }
    return true;
  }

  requestRematch() {
    if (this.role !== 'host' || !this.hostRoom) return false;
    if (this.countdownTimer) clearTimeout(this.countdownTimer);
    this.hostRoom.status = 'lobby';
    this.hostRoom.results = [];
    this.hostRoom.players.forEach((p) => {
      p.ready = (p.id === this.myId);
      p.finished = false;
      p.finishTime = null;
      p.progress = 0;
    });
    this._hostBroadcastRoomState();
    return true;
  }

  clearBuffers() {
    this.remoteBuffers.clear();
  }

  getInterpolatedRemoteStates(nowMs = performance.now()) {
    const out = new Map();
    const renderTime = nowMs - this.interpDelayMs;

    for (const [id, buf] of this.remoteBuffers.entries()) {
      if (!buf.length) continue;
      if (buf.length === 1) {
        out.set(id, buf[0].state);
        continue;
      }

      const latest = buf[buf.length - 1];
      if (renderTime >= latest.recvAt) {
        const dtMs = Math.min(this.maxExtrapMs, renderTime - latest.recvAt);
        const dt = (dtMs / 1000) * 0.88;
        const s = latest.state;
        out.set(id, {
          ...s,
          x: s.x + (s.vx || 0) * dt,
          z: s.z + (s.vz || 0) * dt,
        });
        continue;
      }

      const oldest = buf[0];
      if (renderTime <= oldest.recvAt) {
        out.set(id, oldest.state);
        continue;
      }

      for (let i = buf.length - 2; i >= 0; i--) {
        const a = buf[i];
        const b = buf[i + 1];
        if (renderTime >= a.recvAt && renderTime <= b.recvAt) {
          const span = Math.max(1, b.recvAt - a.recvAt);
          const alpha = Math.max(0, Math.min(1, (renderTime - a.recvAt) / span));
          out.set(id, {
            x: lerp(a.state.x, b.state.x, alpha),
            y: lerp(a.state.y, b.state.y, alpha),
            z: lerp(a.state.z, b.state.z, alpha),
            vx: lerp(a.state.vx || 0, b.state.vx || 0, alpha),
            vz: lerp(a.state.vz || 0, b.state.vz || 0, alpha),
            yaw: lerpAngle(a.state.yaw, b.state.yaw, alpha),
            st: lerp(a.state.st || 0, b.state.st || 0, alpha),
            sp: lerp(a.state.sp || 0, b.state.sp || 0, alpha),
            rpm: lerp(a.state.rpm || 1000, b.state.rpm || 1000, alpha),
            g: b.state.g,
            b: b.state.b,
            d: lerp(a.state.d || 0, b.state.d || 0, alpha),
            p: lerp(a.state.p || 0, b.state.p || 0, alpha),
            pt: lerp(a.state.pt || 0, b.state.pt || 0, alpha),
            rl: lerp(a.state.rl || 0, b.state.rl || 0, alpha),
          });
          break;
        }
      }
    }
    return out;
  }
}
