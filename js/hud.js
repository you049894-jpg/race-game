/**
 * TOUGE COCKPIT MOBILE - Compact Landscape Cockpit HUD, Minimap & Lobby UI.
 */

export function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '--:--.--';
  const totalCs = Math.floor(seconds * 100);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export class HUD {
  constructor(minimapPoints, carSpecs) {
    this.minimapPoints = minimapPoints || [];
    this.carSpecs = carSpecs;
    this.mapCanvas = document.getElementById('minimap-canvas');
    this.mapCtx = this.mapCanvas.getContext('2d');
    this.nameTagsLayer = document.getElementById('name-tags-layer');
    this.tagElements = new Map();
    this.toastTimer = null;
    this.errorTimer = null;
    this.nearMissTimer = null;

    this._computeMapBounds();
    this._bindEls();
  }

  _bindEls() {
    this.elRaceHud = document.getElementById('race-hud');
    this.elMenuOverlay = document.getElementById('menu-overlay');
    this.elResultsOverlay = document.getElementById('results-overlay');
    this.elLobbyHome = document.getElementById('lobby-home');
    this.elOnlineBrowser = document.getElementById('online-browser');
    this.elRoomLobby = document.getElementById('room-lobby');

    this.elPos = document.getElementById('hud-pos');
    this.elTotal = document.getElementById('hud-total');
    this.elLap = document.getElementById('hud-lap');
    this.elTimer = document.getElementById('hud-timer');
    this.elProgFill = document.getElementById('hud-progress-fill');
    this.elProgPct = document.getElementById('hud-progress-pct');
    this.elCourseName = document.getElementById('hud-course-name');
    this.elPing = document.getElementById('hud-ping');

    this.elGear = document.getElementById('hud-gear');
    this.elTx = document.getElementById('hud-tx');
    this.elSpeed = document.getElementById('hud-speed');
    this.elRpmFill = document.getElementById('hud-rpm-fill');
    this.elFps = document.getElementById('hud-fps');
    this.elShiftDown = document.getElementById('btn-shift-down');
    this.elShiftUp = document.getElementById('btn-shift-up');

    this.elBadgeDrift = document.getElementById('badge-drift');
    this.elBadgeGutter = document.getElementById('badge-gutter');
    this.elBadgeNearMiss = document.getElementById('badge-nearmiss');

    this.elCountdown = document.getElementById('countdown-overlay');
    this.elSectorToast = document.getElementById('sector-toast');
    this.elWrongWay = document.getElementById('wrong-way-banner');

    this.elBtnMirrorEco = document.getElementById('btn-mirror-eco');
    this.elBtnCam = document.getElementById('btn-cam');
    this.elBtnMute = document.getElementById('btn-mute');

    this.elConnBadge = document.getElementById('conn-badge');
    this.elRoomsList = document.getElementById('rooms-list');
    this.elLobbyRoomName = document.getElementById('lobby-room-name');
    this.elLobbyRoomCode = document.getElementById('lobby-room-code');
    this.elLobbyPlayers = document.getElementById('lobby-players');
    this.elLobbyCourseBtns = document.getElementById('lobby-course-buttons');
    this.elBtnStartRace = document.getElementById('btn-start-race');
    this.elBtnToggleReady = document.getElementById('btn-toggle-ready');
    this.elMenuError = document.getElementById('menu-error');

    this.elResultsKicker = document.getElementById('results-kicker');
    this.elResultsBody = document.getElementById('results-tbody');
    this.elResultsPb = document.getElementById('results-pb');
    this.elBtnRematch = document.getElementById('btn-rematch');
  }

  _computeMapBounds() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of this.minimapPoints) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 10;
    const w = this.mapCanvas.width - pad * 2;
    const h = this.mapCanvas.height - pad * 2;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min(w / spanX, h / spanZ);
    const offX = (this.mapCanvas.width - spanX * scale) * 0.5;
    const offY = (this.mapCanvas.height - spanZ * scale) * 0.5;
    this.mapTransform = (x, z) => ({
      mx: offX + (x - minX) * scale,
      my: offY + (z - minZ) * scale,
    });
  }

  setMinimapPoints(points, courseSpec = null) {
    this.minimapPoints = points || [];
    this._computeMapBounds();
    if (courseSpec) {
      if (this.elCourseName) this.elCourseName.textContent = courseSpec.shortTitle;
      if (this.elResultsKicker) this.elResultsKicker.textContent = `${courseSpec.shortTitle} FINISH`;
    }
  }

  setScreen(screen) {
    this.elMenuOverlay.classList.toggle('hidden', screen === 'race' || screen === 'results');
    this.elRaceHud.classList.toggle('hidden', screen !== 'race');
    this.elResultsOverlay.classList.toggle('hidden', screen !== 'results');
    this.elLobbyHome.classList.toggle('hidden', screen !== 'menu');
    this.elOnlineBrowser.classList.toggle('hidden', screen !== 'browser');
    this.elRoomLobby.classList.toggle('hidden', screen !== 'room');
    if (screen !== 'race') {
      this.clearNameTags();
      this.elCountdown.classList.add('hidden');
      this.elWrongWay.classList.add('hidden');
    }
  }

  setConnectionStatus(online) {
    this.elConnBadge.textContent = online ? 'ONLINE' : 'OFFLINE';
    this.elConnBadge.classList.toggle('online', online);
    this.elConnBadge.classList.toggle('offline', !online);
  }

  showMenuError(message) {
    this.elMenuError.textContent = message;
    this.elMenuError.classList.remove('hidden');
    if (this.errorTimer) clearTimeout(this.errorTimer);
    this.errorTimer = setTimeout(() => this.elMenuError.classList.add('hidden'), 3600);
  }

  showCountdown(text, isGo = false) {
    if (!text) {
      this.elCountdown.classList.add('hidden');
      return;
    }
    this.elCountdown.textContent = text;
    this.elCountdown.classList.toggle('go', isGo);
    this.elCountdown.classList.remove('hidden');
  }

  showSectorToast(text) {
    this.elSectorToast.textContent = text;
    this.elSectorToast.classList.remove('hidden');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.elSectorToast.classList.add('hidden'), 2200);
  }

  showNearMiss(combo = 1) {
    this.elBadgeNearMiss.textContent = combo > 1 ? `NEAR MISS ×${combo} BOOST!` : 'NEAR MISS BOOST!';
    this.elBadgeNearMiss.classList.remove('hidden');
    if (this.nearMissTimer) clearTimeout(this.nearMissTimer);
    this.nearMissTimer = setTimeout(() => this.elBadgeNearMiss.classList.add('hidden'), 1350);
  }

  updateRaceHud({
    physics,
    spec,
    autoTx,
    fps,
    pingMs,
    isOnline,
    camName,
    mirrorEco,
    muted,
    standings,
    rivalsMapPoints,
    trafficMapPoints = [],
  }) {
    const myRank = standings.findIndex((s) => s.isSelf) + 1 || 1;
    this.elPos.textContent = String(myRank);
    this.elTotal.textContent = `/${standings.length}`;
    if (this.elLap) {
      if (physics.totalLaps > 1) {
        this.elLap.textContent = `LAP ${Math.min(physics.currentLap, physics.totalLaps)}/${physics.totalLaps}`;
        this.elLap.classList.remove('hidden');
      } else {
        this.elLap.classList.add('hidden');
      }
    }
    this.elTimer.textContent = formatTime(physics.lapTime);
    const pct = Math.round(physics.progress * 100);
    this.elProgFill.style.width = `${pct}%`;
    this.elProgPct.textContent = `${pct}%`;
    this.elPing.textContent = isOnline ? (pingMs ? `${pingMs}ms` : 'ON') : 'SOLO';

    this.elGear.textContent = physics.gear === -1 ? 'R' : physics.gear === 0 ? 'N' : String(physics.gear);
    this.elTx.textContent = autoTx ? 'AT' : 'MT';
    this.elShiftDown.classList.add('hidden');
    this.elShiftUp.classList.add('hidden');
    this.elSpeed.textContent = String(Math.round(physics.speedKmh));
    this.elRpmFill.style.width = `${Math.min(100, Math.round((physics.rpm / spec.redlineRpm) * 100))}%`;
    this.elFps.textContent = `${fps}FPS`;

    this.elBadgeDrift.classList.toggle('hidden', !physics.isDrifting);
    this.elBadgeGutter.classList.toggle('hidden', !physics.gutterHook);
    this.elWrongWay.classList.toggle('hidden', !physics.wrongWay);

    this.elBtnMirrorEco.textContent = mirrorEco ? '鏡: ECO' : '鏡: HIGH';
    this.elBtnCam.textContent = camName === 'COCKPIT' ? '運転席' : '後方';
    this.elBtnMute.textContent = muted ? '🔇' : '🔊';

    this._drawMinimap(physics, rivalsMapPoints, trafficMapPoints);
  }

  _drawMinimap(physics, rivalsMapPoints, trafficMapPoints = []) {
    const ctx = this.mapCtx;
    const w = this.mapCanvas.width;
    const h = this.mapCanvas.height;
    ctx.clearRect(0, 0, w, h);
    if (this.minimapPoints.length < 2) return;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    this.minimapPoints.forEach((p, idx) => {
      const { mx, my } = this.mapTransform(p.x, p.z);
      if (idx === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.stroke();

    ctx.strokeStyle = 'rgba(226,232,240,0.75)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    for (const t of trafficMapPoints) {
      const { mx, my } = this.mapTransform(t.x, t.z);
      ctx.fillStyle = t.color || 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(mx, my, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const r of rivalsMapPoints) {
      const { mx, my } = this.mapTransform(r.x, r.z);
      ctx.fillStyle = r.color || '#38bdf8';
      ctx.beginPath();
      ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const me = this.mapTransform(physics.x, physics.z);
    ctx.save();
    ctx.translate(me.mx, me.my);
    ctx.rotate(Math.atan2(Math.cos(physics.yaw), Math.sin(physics.yaw)));
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(5.5, 0);
    ctx.lineTo(-4, -3.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  updateNameTags(labels) {
    const alive = new Set();
    for (const l of labels) {
      alive.add(l.id);
      let el = this.tagElements.get(l.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'name-tag';
        this.nameTagsLayer.appendChild(el);
        this.tagElements.set(l.id, el);
      }
      el.style.left = `${l.x}px`;
      el.style.top = `${l.y}px`;
      el.innerHTML = `<span class="dot" style="background:${escapeHtml(l.color)}"></span>`
        + `<span>${escapeHtml(l.name)}</span>`
        + `<span class="dist">${l.dist}m</span>`;
    }
    for (const [id, el] of this.tagElements.entries()) {
      if (!alive.has(id)) {
        el.remove();
        this.tagElements.delete(id);
      }
    }
  }

  clearNameTags() {
    for (const el of this.tagElements.values()) el.remove();
    this.tagElements.clear();
  }

  renderRoomsList(rooms, onJoin, courseSpecs = {}) {
    if (!rooms || rooms.length === 0) {
      this.elRoomsList.innerHTML = '<div class="empty-note">現在アクティブなルームはありません。新規作成してください。</div>';
      return;
    }
    this.elRoomsList.innerHTML = '';
    for (const r of rooms) {
      const row = document.createElement('div');
      row.className = 'room-item';
      const courseName = courseSpecs[r.courseId]?.name
        || (r.courseId === 'kart_race' ? 'サーキット3周' : r.courseId === 'free_circuit' ? 'フリーサーキット' : r.courseId === 'day_city' ? '昼の住宅街' : r.courseId === 'residential' ? '夜の住宅街' : '秋名ダウンヒル');
      const canJoin = r.status === 'lobby' && r.count < r.maxPlayers;
      row.innerHTML = `
        <div><strong>${escapeHtml(r.name)}</strong> <span class="badge-pill host">${escapeHtml(r.code)}</span>
        <span style="color:var(--text-dim);font-size:11px;margin-left:6px;">${escapeHtml(courseName)} • ${r.count}/${r.maxPlayers}</span></div>
        <button class="btn-primary small" type="button" ${canJoin ? '' : 'disabled'}>参加</button>
      `;
      row.querySelector('button').addEventListener('click', () => onJoin(r.code));
      this.elRoomsList.appendChild(row);
    }
  }

  renderRoomLobby(room, myId, courseList = [], onSelectCourse = null) {
    if (!room) return;
    this.elLobbyRoomName.textContent = room.name;
    this.elLobbyRoomCode.textContent = room.code;
    const isHost = room.hostId === myId;
    const me = (room.players || []).find((p) => p.id === myId);

    this.elLobbyCourseBtns.innerHTML = '';
    for (const cs of courseList) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.course = cs.id;
      btn.className = `course-chip ${room.courseId === cs.id ? 'active' : ''}`;
      btn.textContent = cs.name;
      btn.disabled = !isHost;
      btn.addEventListener('click', () => {
        if (isHost && onSelectCourse) onSelectCourse(cs.id);
      });
      this.elLobbyCourseBtns.appendChild(btn);
    }

    this.elLobbyPlayers.innerHTML = (room.players || []).map((p) => {
      const spec = this.carSpecs[p.carId] || this.carSpecs.trueno86;
      const hostBadge = p.id === room.hostId ? '<span class="badge-pill host">HOST</span>' : '';
      const readyBadge = p.ready ? '<span class="badge-pill ready">READY</span>' : '<span class="badge-pill wait">待機中</span>';
      return `<div class="player-item"><div><strong>${escapeHtml(p.name)}</strong>${hostBadge} <span style="color:var(--text-dim);font-size:11px;">${escapeHtml(spec.name)}</span></div>${readyBadge}</div>`;
    }).join('');

    this.elBtnStartRace.disabled = !isHost;
    this.elBtnToggleReady.classList.toggle('hidden', isHost);
    if (me && !isHost) this.elBtnToggleReady.textContent = me.ready ? '準備解除' : '準備完了';
  }

  renderResults(results, myId, isNewPb, isOnline, isHost) {
    this.elResultsPb.classList.toggle('hidden', !isNewPb);
    this.elResultsBody.innerHTML = results.map((r) => {
      const spec = this.carSpecs[r.carId] || this.carSpecs.trueno86;
      const timeText = r.finished ? formatTime(r.finishTime) : `走行中 (${Math.round((r.progress || 0) * 100)}%)`;
      const gapText = r.finished ? (r.rank === 1 ? '---' : r.gap != null ? `+${r.gap.toFixed(2)}s` : '--') : '--';
      return `<tr class="${r.id === myId ? 'self-row' : ''}"><td><strong>${r.rank}</strong></td><td>${escapeHtml(r.name)}</td><td>${escapeHtml(spec.name)}</td><td>${timeText}</td><td>${gapText}</td></tr>`;
    }).join('');
    if (isOnline) {
      this.elBtnRematch.textContent = isHost ? 'ロビーへ戻って再戦' : 'ホストの操作待ち...';
      this.elBtnRematch.disabled = !isHost;
    } else {
      this.elBtnRematch.textContent = 'もう一度走る';
      this.elBtnRematch.disabled = false;
    }
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
