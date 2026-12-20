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

const PEER_OPTIONS = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ],
  },
};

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
    this._stopTimers();
    if (this.countdownTimer) {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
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
    this.role = 'host';
    const code = randomRoomCode();
    const peerId = ROOM_PREFIX + code;
    const safeRoomName = (roomName && roomName.trim())
      ? roomName.trim().slice(0, 24)
      : `${this.profile.name} のP2Pルーム`;

    const peer = new window.Peer(peerId, PEER_OPTIONS);
    this.peer = peer;

    peer.on('open', () => {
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

    peer.on('error', (err) => {
      if (err && err.type === 'unavailable-id' && attempt < 3) {
        this.createRoom(roomName, profile, courseId, attempt + 1);
        return;
      }
      this.handlers.onError?.(`P2Pホスト接続エラー: ${err?.type || 'unknown'}`);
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
    this.role = 'guest';
    const hostPeerId = ROOM_PREFIX + cleanCode;
    const peer = new window.Peer(undefined, PEER_OPTIONS);
    this.peer = peer;

    peer.on('open', (myPeerId) => {
      this.myId = myPeerId;
      this.connected = true;
      this.handlers.onConnectionChange?.(true);

      const ctrlConn = peer.connect(hostPeerId, { label: 'ctrl', reliable: true });
      const stateConn = peer.connect(hostPeerId, { label: 'state', reliable: false });
      this.hostCtrlConn = ctrlConn;
      this.hostStateConn = stateConn;

      ctrlConn.on('open', () => {
        this._safeSend(ctrlConn, {
          type: 'join_req',
          name: this.profile.name,
          carId: this.profile.carId,
          color: this.profile.color,
        });
        this._startGuestPing();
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

    peer.on('error', (err) => {
      if (err && err.type === 'peer-unavailable') {
        this.handlers.onError?.(`ルーム「${cleanCode}」が見つかりません。コードを確認してください。`);
      } else {
        this.handlers.onError?.(`P2P接続エラー: ${err?.type || 'unknown'}`);
      }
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
