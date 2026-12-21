/**
 * TOUGE COCKPIT MOBILE - Main Game Loop & App Controller.
 * Landscape smartphone 3D online racing with:
 *   - Driver's seat RHD cockpit & 3 live optical mirrors (Room / Left / Right)
 *   - Left-side analog Brake & Accelerator pedals + Handbrake
 *   - Right-side realistic ±360° Steering Wheel with caster self-centering
 *   - Fullscreen & landscape orientation lock request
 */

import { CAR_LIST, CAR_SPECS, COURSE_LIST, COURSE_SPECS, TougeTrack } from './track.js';
import { CarPhysics } from './physics.js';
import { SoundEngine } from './audio.js';
import { GameScene } from './scene.js';
import { NetworkClient } from './network.js';
import { MobileControls } from './controls.js';
import { HUD, formatTime } from './hud.js';

const STORAGE_KEY_PB_PREFIX = 'touge_cockpit_pb_v1_';
const STORAGE_KEY_PROFILE = 'touge_cockpit_profile_v1';

class TougeCockpitApp {
  constructor() {
    this.mode = 'menu'; // 'menu' | 'browser' | 'room' | 'countdown' | 'racing' | 'results'
    this.isOnlineRace = false;
    this.profile = this._loadProfile();
    this.autoTx = this.profile.autoTx !== false;
    this.courseId = this.profile.courseId || 'akina';
    this.currentSpec = CAR_SPECS[this.profile.carId] || CAR_SPECS.trueno86;
    this.bestTime = this._loadBestTime(this.courseId);

    this.countdownRemaining = 0;
    this.lastCountdownInt = 4;
    this.goBannerTimer = 0;
    this.netSendTimer = 0;
    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.fpsValue = 60;
    this.isNewPb = false;
    this.nearMissCombo = 0;
    this.nearMissComboTimer = 0;
    this.bumpCooldown = 0;
    this.pvpBumpCooldown = 0;
    this.wallSoundCooldown = 0;
    this.manualShiftQueue = { up: false, down: false };

    const rawInvite = new URLSearchParams(window.location.search).get('room');
    this.pendingInviteCode = rawInvite ? rawInvite.trim().toUpperCase().slice(0, 4) : null;

    this.track = new TougeTrack(this.courseId);
    this.physics = new CarPhysics(this.track, this.currentSpec);
    this.sound = new SoundEngine();
    this.scene = new GameScene(document.getElementById('scene-container'), this.track);
    this.scene.setPlayerCar(this.currentSpec, this.currentSpec.color);
    this.hud = new HUD(this.scene.minimapPoints, CAR_SPECS);
    this.hud.setMinimapPoints(this.scene.minimapPoints, this.track.courseSpec);

    this.controls = new MobileControls({
      onInteract: () => this.sound.unlock(),
      onToggleTx: () => this._setAutoTx(!this.autoTx),
      onCycleCam: () => { this.scene.cycleCamera(); },
      onReset: () => {
        if (this.mode === 'racing') {
          this.physics.resetOnTrack();
          this.controls.resetWheel();
          this.scene.snapCameraToCar(this.physics);
        }
      },
    });

    this.net = new NetworkClient({
      onConnectionChange: (online) => this.hud.setConnectionStatus(online),
      onWelcome: () => {
        if (this.pendingInviteCode && this.pendingInviteCode.length === 4) {
          const code = this.pendingInviteCode;
          this.pendingInviteCode = null;
          try { window.history.replaceState({}, '', window.location.pathname); } catch {}
          this.mode = 'browser';
          this.hud.setScreen('browser');
          this._joinRoom(code);
        }
      },
      onRoomsList: (rooms) => this.hud.renderRoomsList(rooms, (code) => this._joinRoom(code), COURSE_SPECS),
      onRoomState: (room) => this._handleRoomState(room),
      onCountdown: (msg) => this._handleOnlineCountdown(msg),
      onRaceGo: () => this._handleOnlineGo(),
      onRaceResults: (results) => this._handleOnlineResults(results),
      onError: (err) => this.hud.showMenuError(err),
    });

    this._initUI();
    this.net.connect(this.profile);

    this.lastTs = performance.now();
    requestAnimationFrame((ts) => this._loop(ts));
  }

  _requestLandscapeFullscreen() {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen && !document.fullscreenElement) {
        el.requestFullscreen().then(() => {
          screen.orientation?.lock?.('landscape').catch(() => {});
        }).catch(() => {});
      } else {
        screen.orientation?.lock?.('landscape').catch(() => {});
      }
    } catch {
      // Safari / unsupported browsers gracefully skip fullscreen lock
    }
  }

  _loadBestTime(courseId = this.courseId) {
    try {
      const val = parseFloat(localStorage.getItem(STORAGE_KEY_PB_PREFIX + courseId) || '');
      return Number.isFinite(val) && val > 0 ? val : null;
    } catch {
      return null;
    }
  }

  _saveBestTime(val, courseId = this.courseId) {
    this.bestTime = val;
    try { localStorage.setItem(STORAGE_KEY_PB_PREFIX + courseId, String(val)); } catch {}
  }

  _loadProfile() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_PROFILE) || '{}');
      const carId = CAR_SPECS[raw.carId] ? raw.carId : 'trueno86';
      const courseId = COURSE_SPECS[raw.courseId] ? raw.courseId : 'akina';
      return {
        name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 16) : 'DRIVER',
        carId,
        courseId,
        color: CAR_SPECS[carId].color,
        autoTx: raw.autoTx !== false,
      };
    } catch {
      return { name: 'DRIVER', carId: 'trueno86', courseId: 'akina', color: CAR_SPECS.trueno86.color, autoTx: true };
    }
  }

  _saveProfile() {
    try { localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(this.profile)); } catch {}
  }

  _setAutoTx(flag) {
    this.autoTx = Boolean(flag);
    this.profile.autoTx = this.autoTx;
    this._saveProfile();
    if (this.autoTx && this.physics.gear === 0) {
      this.physics.gear = 1;
    }
    this.btnModeAt?.classList.toggle('active', this.autoTx);
    this.btnModeMt?.classList.toggle('active', !this.autoTx);
    this.controls?.syncShifterVisual(this.physics.gear, !this.autoTx, this.physics.clutchWarningTimer > 0);
  }

  _applyCourse(courseId, trafficSeed = null) {
    const nextId = COURSE_SPECS[courseId] ? courseId : 'akina';
    this.courseId = nextId;
    this.profile.courseId = nextId;
    this.bestTime = this._loadBestTime(nextId);
    this._saveProfile();

    this.track = new TougeTrack(nextId);
    this.physics.setTrack(this.track);
    this.scene.setTrack(this.track, trafficSeed);
    this.hud.setMinimapPoints(this.scene.minimapPoints, this.track.courseSpec);
    this.renderCourseCards?.();
  }

  _initUI() {
    // Portrait warning dismiss (helpful on narrow desktop windows)
    document.getElementById('btn-dismiss-portrait')?.addEventListener('click', () => {
      document.getElementById('portrait-guard')?.classList.add('dismissed');
    });

    const nameInput = document.getElementById('input-player-name');
    nameInput.value = this.profile.name;
    nameInput.addEventListener('change', () => this._syncProfileFromInputs());
    nameInput.addEventListener('blur', () => this._syncProfileFromInputs());

    // Course selector
    const courseContainer = document.getElementById('course-selector');
    this.renderCourseCards = () => {
      courseContainer.innerHTML = '';
      for (const cs of COURSE_LIST) {
        const card = document.createElement('button');
        card.type = 'button';
        card.dataset.course = cs.id;
        card.className = `course-card ${cs.id === this.courseId ? 'selected' : ''}`;
        card.innerHTML = `
          <div class="course-head"><span class="course-title">${cs.name}</span><span class="course-tag">${cs.lanesLabel}</span></div>
          <div class="course-sub">${cs.lengthLabel} • ${cs.subtitle}</div>
        `;
        card.addEventListener('click', () => {
          this.sound.unlock();
          if (cs.id !== this.courseId) this._applyCourse(cs.id);
          if (this.net.room && this.net.room.hostId === this.net.myId) this.net.setCourse(cs.id);
        });
        courseContainer.appendChild(card);
      }
    };
    this.renderCourseCards();

    // Car selector
    const carContainer = document.getElementById('car-selector');
    const renderCars = () => {
      carContainer.innerHTML = '';
      for (const spec of CAR_LIST) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `car-card ${spec.id === this.profile.carId ? 'selected' : ''}`;
        card.innerHTML = `
          <div class="car-card-head"><span class="car-name">${spec.name}</span><span class="car-dt">${spec.drivetrain}</span></div>
          <div class="car-swatch" style="background:${spec.color};"></div>
          <div class="stat-row"><span>GRIP</span><div class="stat-track"><div class="stat-fill" style="width:${spec.stats.grip}%"></div></div></div>
          <div class="stat-row"><span>DRIFT</span><div class="stat-track"><div class="stat-fill" style="width:${spec.stats.drift}%"></div></div></div>
          <div class="stat-row"><span>SPD</span><div class="stat-track"><div class="stat-fill" style="width:${spec.stats.speed}%"></div></div></div>
        `;
        card.addEventListener('click', () => {
          this.sound.unlock();
          this.profile.carId = spec.id;
          this.profile.color = spec.color;
          this.currentSpec = spec;
          this.physics.setSpec(spec);
          this.scene.setPlayerCar(spec, spec.color);
          this._saveProfile();
          this.net.updateProfile(this.profile);
          renderCars();
        });
        carContainer.appendChild(card);
      }
    };
    renderCars();

    // AT / MT Transmission Mode Selector
    this.btnModeAt = document.getElementById('btn-mode-at');
    this.btnModeMt = document.getElementById('btn-mode-mt');
    this.btnModeAt?.addEventListener('click', () => {
      this.sound.unlock();
      this._setAutoTx(true);
    });
    this.btnModeMt?.addEventListener('click', () => {
      this.sound.unlock();
      this._setAutoTx(false);
    });
    this._setAutoTx(this.autoTx);

    // Menu buttons
    document.getElementById('btn-solo').addEventListener('click', () => {
      this.sound.unlock();
      this._requestLandscapeFullscreen();
      this._syncProfileFromInputs();
      this._startSoloRace();
    });

    document.getElementById('btn-open-online').addEventListener('click', () => {
      this.sound.unlock();
      this._syncProfileFromInputs();
      if (!this.net.connected) {
        this.net.connect(this.profile);
        this.hud.showMenuError('サーバーに接続中です...');
      }
      this.mode = 'browser';
      this.hud.setScreen('browser');
      this.net.listRooms();
    });

    document.getElementById('btn-back-home').addEventListener('click', () => {
      this.mode = 'menu';
      this.hud.setScreen('menu');
    });

    document.getElementById('btn-refresh-rooms')?.addEventListener('click', () => this.net.listRooms());

    document.getElementById('btn-create-room').addEventListener('click', () => {
      this.sound.unlock();
      this._syncProfileFromInputs();
      const roomName = document.getElementById('input-room-name').value.trim();
      if (!this.net.createRoom(roomName, this.profile, this.courseId)) {
        this.hud.showMenuError('オンラインサーバーに接続できていません。');
      }
    });

    document.getElementById('btn-join-code').addEventListener('click', () => {
      this.sound.unlock();
      const code = document.getElementById('input-room-code').value.trim().toUpperCase();
      if (code.length < 4) {
        this.hud.showMenuError('4文字のコードを入力してください。');
        return;
      }
      this._joinRoom(code);
    });

    document.getElementById('btn-leave-room').addEventListener('click', () => {
      this.net.leaveRoom();
      this.scene.clearRemoteCars();
      this.mode = 'browser';
      this.hud.setScreen('browser');
    });

    document.getElementById('btn-copy-code').addEventListener('click', () => {
      const code = this.net.room?.code;
      if (!code) return;
      navigator.clipboard?.writeText(code).catch(() => {});
      this.hud.showMenuError(`コード「${code}」をコピーしました。`);
    });

    document.getElementById('btn-copy-invite').addEventListener('click', () => {
      const code = this.net.room?.code;
      if (!code) return;
      const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      this.hud.showMenuError('招待URLをコピーしました！友達に送ってください。');
    });

    document.getElementById('btn-toggle-ready').addEventListener('click', () => {
      const me = (this.net.room?.players || []).find((p) => p.id === this.net.myId);
      this.net.setReady(!(me && me.ready));
    });

    document.getElementById('btn-start-race').addEventListener('click', () => {
      this.sound.unlock();
      this._requestLandscapeFullscreen();
      this.net.startRace();
    });

    // Cockpit HUD Quick Controls
    document.getElementById('btn-mirror-eco').addEventListener('click', () => this.scene.toggleMirrorEco());
    document.getElementById('btn-cam').addEventListener('click', () => this.scene.cycleCamera());
    document.getElementById('btn-mute').addEventListener('click', () => {
      this.sound.unlock();
      this.sound.setMuted(!this.sound.isMuted());
    });
    document.getElementById('btn-reset').addEventListener('click', () => {
      if (this.mode === 'racing') {
        this.physics.resetOnTrack();
        this.controls.resetWheel();
        this.scene.snapCameraToCar(this.physics);
      }
    });
    document.getElementById('btn-exit-race').addEventListener('click', () => this._exitToMenu());

    document.getElementById('btn-tx-toggle').addEventListener('click', () => {
      this._setAutoTx(!this.autoTx);
    });
    document.getElementById('btn-shift-up').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.manualShiftQueue.up = true;
    });
    document.getElementById('btn-shift-down').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.manualShiftQueue.down = true;
    });

    // Results
    document.getElementById('btn-rematch').addEventListener('click', () => {
      this.sound.unlock();
      if (this.isOnlineRace) this.net.requestRematch();
      else this._startSoloRace();
    });
    document.getElementById('btn-results-menu').addEventListener('click', () => this._exitToMenu());
  }

  _syncProfileFromInputs() {
    const rawName = document.getElementById('input-player-name').value.trim();
    this.profile.name = (rawName || 'DRIVER').slice(0, 16);
    this._saveProfile();
    if (this.net.connected) this.net.updateProfile(this.profile);
  }

  _joinRoom(code) {
    this._syncProfileFromInputs();
    if (!this.net.joinRoom(code, this.profile)) {
      this.hud.showMenuError('オンラインサーバーに接続できていません。');
    }
  }

  _startSoloRace() {
    this.isOnlineRace = false;
    this.isNewPb = false;
    this.nearMissCombo = 0;
    this.nearMissComboTimer = 0;
    this.scene.clearRemoteCars();
    if (this.track.hasTraffic) this.scene.resetTraffic(202612);
    this.physics.setSpec(this.currentSpec);
    this.physics.resetToSlot(0);
    this.controls.resetWheel();
    this.scene.cameraMode = 0; // Always start in Driver's Seat Cockpit!
    this.scene.snapCameraToCar(this.physics);
    this.countdownRemaining = 3.0;
    this.lastCountdownInt = 4;
    this.goBannerTimer = 0;
    this.mode = 'countdown';
    this.hud.setScreen('race');
  }

  _handleRoomState(room) {
    if (!room) return;
    if (room.courseId && room.courseId !== this.courseId && ['browser', 'menu', 'room', 'results'].includes(this.mode)) {
      this._applyCourse(room.courseId);
    }
    if (['browser', 'menu', 'room'].includes(this.mode)) {
      this.mode = 'room';
      this.hud.setScreen('room');
      this.hud.renderRoomLobby(room, this.net.myId, COURSE_LIST, (cid) => this.net.setCourse(cid));
    } else if (this.mode === 'results' && room.status === 'lobby') {
      this.scene.clearRemoteCars();
      this.mode = 'room';
      this.hud.setScreen('room');
      this.hud.renderRoomLobby(room, this.net.myId, COURSE_LIST, (cid) => this.net.setCourse(cid));
    } else if (this.mode === 'countdown' || this.mode === 'racing') {
      this.scene.syncRemoteRoster(room.players || [], this.net.myId, CAR_SPECS);
    }
  }

  _handleOnlineCountdown(msg) {
    const room = this.net.room;
    if (!room) return;
    this.isOnlineRace = true;
    this.isNewPb = false;
    this.nearMissCombo = 0;
    this.nearMissComboTimer = 0;

    const targetCourse = msg.courseId || room.courseId || 'akina';
    const seed = Number(msg.trafficSeed) || 202612;
    if (targetCourse !== this.courseId) this._applyCourse(targetCourse, seed);
    else if (this.track.hasTraffic) this.scene.resetTraffic(seed);

    const grid = msg.grid || [];
    const mySlotEntry = grid.find((g) => g.id === this.net.myId);
    const mySlot = mySlotEntry ? mySlotEntry.slot : 0;

    this.physics.setSpec(this.currentSpec);
    this.physics.resetToSlot(mySlot);
    this.controls.resetWheel();
    this.scene.cameraMode = 0;
    this.scene.snapCameraToCar(this.physics);
    this.scene.syncRemoteRoster(room.players || [], this.net.myId, CAR_SPECS);

    this.countdownRemaining = Number(msg.countdownSec) || 3.0;
    this.lastCountdownInt = 4;
    this.goBannerTimer = 0;
    this.mode = 'countdown';
    this.hud.setScreen('race');
    this.net.sendState(this.physics.getNetworkSnapshot());
  }

  _handleOnlineGo() {
    if (this.mode === 'countdown') {
      this.countdownRemaining = 0;
      this.mode = 'racing';
      this.goBannerTimer = 1.0;
      this.hud.showCountdown('GO!', true);
      this.sound.playCountdownBeep(true);
    }
  }

  _handleOnlineResults(results) {
    if (!this.isOnlineRace) return;
    if (this.physics.finished || this.mode === 'results') {
      const isHost = this.net.room?.hostId === this.net.myId;
      this.hud.renderResults(results, this.net.myId, this.isNewPb, true, isHost);
      this.mode = 'results';
      this.hud.setScreen('results');
    }
  }

  _exitToMenu() {
    if (this.net.room) this.net.leaveRoom();
    this.scene.clearRemoteCars();
    this.isOnlineRace = false;
    this.physics.resetToSlot(0);
    this.controls.resetWheel();
    this.mode = 'menu';
    this.hud.setScreen('menu');
  }

  _loop(ts) {
    requestAnimationFrame((nextTs) => this._loop(nextTs));
    try {
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;

      this.fpsFrames++;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 0.5) {
        this.fpsValue = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }

      const input = this.controls.readInput(this.autoTx);
      if (this.manualShiftQueue.up) { input.shiftUp = true; this.manualShiftQueue.up = false; }
      if (this.manualShiftQueue.down) { input.shiftDown = true; this.manualShiftQueue.down = false; }

      const isMenuLike = ['menu', 'browser', 'room'].includes(this.mode);

      if (this.scene.trafficManager) {
        const focusS = this.physics.trackSample ? this.physics.trackSample.s : null;
        this.scene.trafficManager.update(dt, focusS);
      }

      if (this.bumpCooldown > 0) this.bumpCooldown -= dt;
      if (this.pvpBumpCooldown > 0) this.pvpBumpCooldown -= dt;
      if (this.wallSoundCooldown > 0) this.wallSoundCooldown -= dt;
      if (this.nearMissComboTimer > 0) {
        this.nearMissComboTimer -= dt;
        if (this.nearMissComboTimer <= 0) this.nearMissCombo = 0;
      }

      const remoteStates = (this.isOnlineRace && (this.mode === 'countdown' || this.mode === 'racing'))
        ? this.net.getInterpolatedRemoteStates(performance.now())
        : null;

      if (this.mode === 'countdown') {
        this.countdownRemaining -= dt;
        const num = Math.ceil(this.countdownRemaining);
        if (num > 0 && num < this.lastCountdownInt) {
          this.lastCountdownInt = num;
          this.hud.showCountdown(String(num), false);
          this.sound.playCountdownBeep(false);
        }
        if (this.countdownRemaining <= 0 && !this.isOnlineRace) {
          this.mode = 'racing';
          this.goBannerTimer = 1.0;
          this.hud.showCountdown('GO!', true);
          this.sound.playCountdownBeep(true);
        }
        this.physics.step(dt, input, { locked: true, timingActive: false });
      } else if (this.mode === 'racing') {
        if (this.goBannerTimer > 0) {
          this.goBannerTimer -= dt;
          if (this.goBannerTimer <= 0) this.hud.showCountdown(null);
        }
        const events = this.physics.step(dt, input, { locked: false, timingActive: true });

        if (events.wallImpact > 0 && events.impactPos) {
          this.scene.emitSparks(events.impactPos, events.wallImpact);
          if (this.wallSoundCooldown <= 0) {
            this.sound.playImpact(events.wallImpact);
            this.wallSoundCooldown = 0.22;
          }
        }

        if (remoteStates && remoteStates.size > 0) {
          const pvp = this.physics.resolvePlayerCollision(remoteStates);
          if (pvp.hit) {
            this.scene.emitSparks(pvp.impactPos, pvp.strength);
            if (this.pvpBumpCooldown <= 0) {
              this.sound.playImpact(Math.max(0.28, pvp.strength));
              this.pvpBumpCooldown = 0.22;
            }
          }
        }

        if (this.scene.trafficManager) {
          const tc = this.scene.trafficManager.checkPlayerCollision(this.physics);
          if (tc.hit) {
            this.physics.applyTrafficCollision(tc);
            this.scene.emitSparks(tc.impactPos, tc.strength);
            this.sound.playImpact(tc.strength);
            if (this.bumpCooldown <= 0 && tc.vehicleType !== 'motorcycle' && tc.vehicleType !== 'scooter') {
              this.sound.playHorn();
              this.bumpCooldown = 1.2;
            }
          } else if (tc.nearMiss) {
            this.nearMissCombo += 1;
            this.nearMissComboTimer = 4.5;
            this.physics.triggerNearMissBoost();
            this.hud.showNearMiss(this.nearMissCombo);
            this.sound.playNearMiss();
          }
        }

        if (events.shiftResult === 'ok') {
          this.sound.playShiftClick();
        } else if (events.shiftResult === 'need_clutch') {
          this.sound.playGearGrind();
        } else if (events.shiftResult === 'too_fast_rev') {
          this.sound.playGearGrind();
          this.hud.showSectorToast('停止してからRに入れてください');
        }

        if (events.sectorReached >= 0) {
          this.sound.playSectorChime();
          this.hud.showSectorToast(`SECTOR ${events.sectorReached + 1}  ${formatTime(this.physics.sectorTimes[events.sectorReached])}`);
        }

        if (events.lapCompleted > 0) {
          this.sound.playSectorChime();
          const lapLabel = this.physics.currentLap === this.physics.totalLaps
            ? `FINAL LAP! (LAP ${this.physics.currentLap}/${this.physics.totalLaps})`
            : `LAP ${this.physics.currentLap} / ${this.physics.totalLaps}`;
          this.hud.showSectorToast(lapLabel);
        }

        if (events.justFinished) {
          this.sound.playFinishChime();
          if (this.bestTime === null || this.physics.finishTime < this.bestTime) {
            this._saveBestTime(this.physics.finishTime);
            this.isNewPb = true;
          }
          if (this.isOnlineRace) this.net.sendFinish(this.physics.finishTime);
          this.mode = 'results';
          this.hud.setScreen('results');
          const isHost = !this.isOnlineRace || this.net.room?.hostId === this.net.myId;
          this.hud.renderResults(
            [{
              rank: 1,
              id: this.net.myId || 'self',
              name: this.profile.name,
              carId: this.currentSpec.id,
              finished: true,
              finishTime: this.physics.finishTime,
              gap: 0,
            }],
            this.net.myId || 'self',
            this.isNewPb,
            this.isOnlineRace,
            isHost,
          );
        }
      }

      // Sync on-screen steering wheel SVG & MT clutch/H-pattern shifter with physics state!
      this.controls.syncVisual(this.physics.wheelAngleDeg);
      this.controls.syncShifterVisual(this.physics.gear, !this.autoTx, this.physics.clutchWarningTimer > 0);

      this.sound.update(this.physics, this.currentSpec, input.throttle, this.mode === 'countdown' || this.mode === 'racing');

      if (this.isOnlineRace && (this.mode === 'countdown' || this.mode === 'racing')) {
        this.netSendTimer += dt;
        if (this.netSendTimer >= 0.04) {
          this.netSendTimer = 0;
          this.net.sendState(this.physics.getNetworkSnapshot());
        }
      }

      const standings = [{
        id: this.net.myId || 'self',
        name: this.profile.name,
        progress: this.physics.progress,
        finished: this.physics.finished,
        finishTime: this.physics.finishTime,
        isSelf: true,
      }];
      const rivalsMapPoints = [];
      if (remoteStates) {
        const labels = this.scene.updateRemoteCars(dt, remoteStates);
        this.hud.updateNameTags(labels);
        for (const p of (this.net.room?.players || [])) {
          if (p.id === this.net.myId) continue;
          const st = remoteStates.get(p.id);
          standings.push({
            id: p.id,
            name: p.name,
            progress: st ? (st.p || 0) : (p.progress || 0),
            finished: p.finished,
            finishTime: p.finishTime,
            isSelf: false,
          });
          if (st) rivalsMapPoints.push({ x: st.x, z: st.z, color: p.color });
        }
        standings.sort((a, b) => {
          if (a.finished && b.finished) return (a.finishTime || 0) - (b.finishTime || 0);
          if (a.finished) return -1;
          if (b.finished) return 1;
          return b.progress - a.progress;
        });
      }

      if (this.mode === 'countdown' || this.mode === 'racing') {
        const trafficMapPoints = this.scene.trafficManager ? this.scene.trafficManager.getMinimapDots() : [];
        this.hud.updateRaceHud({
          physics: this.physics,
          spec: this.currentSpec,
          autoTx: this.autoTx,
          fps: this.fpsValue,
          pingMs: this.net.pingMs,
          isOnline: this.isOnlineRace,
          camName: this.scene.getCameraModeName(),
          mirrorEco: this.scene.mirrorEco,
          muted: this.sound.isMuted(),
          standings,
          rivalsMapPoints,
          trafficMapPoints,
        });
      }

      this.scene.render(dt, this.physics, isMenuLike);
    } catch (err) {
      console.error('[TOUGE COCKPIT loop error]', err);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new TougeCockpitApp();
});
