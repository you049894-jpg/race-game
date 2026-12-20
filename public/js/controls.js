/**
 * TOUGE COCKPIT MOBILE - True Multi-Touch Pedals & Real-Car Steering Wheel Controller.
 *   - Bottom-left: Analog Brake pedal & Accelerator pedal (+ Handbrake button)
 *   - Bottom-right: Realistic ±360° rotational Steering Wheel (1:1 angular drag)
 *   - Each control tracks its own pointerId independently so braking + turning +
 *     throttling simultaneously works flawlessly on smartphones & tablets.
 *   - Also provides desktop keyboard fallback (WASD / Arrow / Space / G / Q / E / R).
 */

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export class MobileControls {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;

    this.brakeEl = document.getElementById('pedal-brake');
    this.brakeFill = document.getElementById('pedal-brake-fill');
    this.gasEl = document.getElementById('pedal-gas');
    this.gasFill = document.getElementById('pedal-gas-fill');
    this.hbEl = document.getElementById('btn-handbrake');
    this.revEl = document.getElementById('btn-reverse');
    this.wheelPad = document.getElementById('steering-wheel-pad');
    this.wheelSvg = document.getElementById('steering-wheel-svg');
    this.wheelDegLabel = document.getElementById('steering-deg-label');

    // Independent multi-touch pointer IDs
    this.brakePointerId = null;
    this.gasPointerId = null;
    this.hbPointerId = null;
    this.revPointerId = null;
    this.wheelPointerId = null;

    this.touchBrake = 0;
    this.touchGas = 0;
    this.touchHandbrake = false;
    this.touchReverse = false;
    this.wheelHeld = false;
    this.wheelAngleDeg = 0;
    this.wheelPrevAngle = null;

    // Keyboard fallback state
    this.keys = new Set();
    this.shiftQueue = { up: false, down: false };

    this._bindPedal(this.brakeEl, 'brake');
    this._bindPedal(this.gasEl, 'gas');
    this._bindHandbrake();
    this._bindReverse();
    this._bindSteeringWheel();
    this._bindKeyboard();
    this._bindAntiZoomGuards();
  }

  _bindAntiZoomGuards() {
    // Block iOS Safari pinch-zoom gesture events
    const blockGesture = (e) => { e.preventDefault(); };
    document.addEventListener('gesturestart', blockGesture, { passive: false });
    document.addEventListener('gesturechange', blockGesture, { passive: false });
    document.addEventListener('gestureend', blockGesture, { passive: false });

    // Block multi-touch pinch zoom on viewport while allowing multi-touch controls
    document.addEventListener('touchstart', (e) => {
      if (e.touches.length > 1) e.preventDefault();
    }, { passive: false });
    document.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) e.preventDefault();
    }, { passive: false });

    // Block iOS double-tap zoom during rapid steering/pedal taps
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      const tag = e.target?.tagName;
      if (now - lastTouchEnd < 320 && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });

    document.addEventListener('dblclick', (e) => {
      const tag = e.target?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
    }, { passive: false });

    document.addEventListener('contextmenu', (e) => {
      const tag = e.target?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
    });

    // Block trackpad/Ctrl+wheel zoom
    document.addEventListener('wheel', (e) => {
      if (e.ctrlKey) e.preventDefault();
    }, { passive: false });
  }

  _bindPedal(el, kind) {
    if (!el) return;

    const updatePressure = (clientY) => {
      const rect = el.getBoundingClientRect();
      // Top edge = 100%, bottom edge = 45% (intuitive heel-to-toe analog modulation)
      const rel = clamp((rect.bottom - clientY) / Math.max(1, rect.height), 0, 1);
      const val = 0.45 + rel * 0.55;
      if (kind === 'brake') {
        this.touchBrake = val;
        if (this.brakeFill) this.brakeFill.style.height = `${Math.round(val * 100)}%`;
      } else {
        this.touchGas = val;
        if (this.gasFill) this.gasFill.style.height = `${Math.round(val * 100)}%`;
      }
    };

    const release = () => {
      if (kind === 'brake') {
        this.brakePointerId = null;
        this.touchBrake = 0;
        el.classList.remove('active');
        if (this.brakeFill) this.brakeFill.style.height = '0%';
      } else {
        this.gasPointerId = null;
        this.touchGas = 0;
        el.classList.remove('active');
        if (this.gasFill) this.gasFill.style.height = '0%';
      }
    };

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onInteract?.();
      const activeId = kind === 'brake' ? this.brakePointerId : this.gasPointerId;
      if (activeId !== null) return;
      if (kind === 'brake') this.brakePointerId = e.pointerId;
      else this.gasPointerId = e.pointerId;
      el.classList.add('active');
      try { el.setPointerCapture(e.pointerId); } catch {}
      updatePressure(e.clientY);
    });

    el.addEventListener('pointermove', (e) => {
      const activeId = kind === 'brake' ? this.brakePointerId : this.gasPointerId;
      if (e.pointerId !== activeId) return;
      e.preventDefault();
      updatePressure(e.clientY);
    });

    el.addEventListener('pointerup', (e) => {
      const activeId = kind === 'brake' ? this.brakePointerId : this.gasPointerId;
      if (e.pointerId === activeId) release();
    });
    el.addEventListener('pointercancel', (e) => {
      const activeId = kind === 'brake' ? this.brakePointerId : this.gasPointerId;
      if (e.pointerId === activeId) release();
    });
  }

  _bindHandbrake() {
    if (!this.hbEl) return;
    const release = () => {
      this.hbPointerId = null;
      this.touchHandbrake = false;
      this.hbEl.classList.remove('active');
    };
    this.hbEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onInteract?.();
      if (this.hbPointerId !== null) return;
      this.hbPointerId = e.pointerId;
      this.touchHandbrake = true;
      this.hbEl.classList.add('active');
      try { this.hbEl.setPointerCapture(e.pointerId); } catch {}
    });
    this.hbEl.addEventListener('pointerup', (e) => {
      if (e.pointerId === this.hbPointerId) release();
    });
    this.hbEl.addEventListener('pointercancel', (e) => {
      if (e.pointerId === this.hbPointerId) release();
    });
  }

  _bindReverse() {
    if (!this.revEl) return;
    const release = () => {
      this.revPointerId = null;
      this.touchReverse = false;
      this.revEl.classList.remove('active');
    };
    this.revEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onInteract?.();
      if (this.revPointerId !== null) return;
      this.revPointerId = e.pointerId;
      this.touchReverse = true;
      this.revEl.classList.add('active');
      try { this.revEl.setPointerCapture(e.pointerId); } catch {}
    });
    this.revEl.addEventListener('pointerup', (e) => {
      if (e.pointerId === this.revPointerId) release();
    });
    this.revEl.addEventListener('pointercancel', (e) => {
      if (e.pointerId === this.revPointerId) release();
    });
  }

  _bindSteeringWheel() {
    if (!this.wheelPad) return;

    const getCenter = () => {
      const r = this.wheelPad.getBoundingClientRect();
      return { cx: r.left + r.width * 0.5, cy: r.top + r.height * 0.5 };
    };

    const release = () => {
      this.wheelPointerId = null;
      this.wheelHeld = false;
      this.wheelPrevAngle = null;
      this.wheelPad.classList.remove('active');
    };

    this.wheelPad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onInteract?.();
      if (this.wheelPointerId !== null) return;
      this.wheelPointerId = e.pointerId;
      this.wheelHeld = true;
      this.wheelPad.classList.add('active');
      try { this.wheelPad.setPointerCapture(e.pointerId); } catch {}
      const { cx, cy } = getCenter();
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      this.wheelPrevAngle = Math.hypot(dx, dy) >= 14 ? Math.atan2(dy, dx) : null;
    });

    this.wheelPad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.wheelPointerId) return;
      e.preventDefault();
      const { cx, cy } = getCenter();
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      if (Math.hypot(dx, dy) < 14) {
        this.wheelPrevAngle = null;
        return;
      }
      const curAngle = Math.atan2(dy, dx);
      if (this.wheelPrevAngle !== null) {
        let dAng = curAngle - this.wheelPrevAngle;
        while (dAng > Math.PI) dAng -= Math.PI * 2;
        while (dAng < -Math.PI) dAng += Math.PI * 2;
        // Screen Y points downward: clockwise drag increases atan2 -> negative wheelAngleDeg (RIGHT)
        const deltaDeg = -(dAng * 180) / Math.PI;
        this.wheelAngleDeg = clamp(this.wheelAngleDeg + deltaDeg * 1.15, -360, 360);
      }
      this.wheelPrevAngle = curAngle;
    });

    this.wheelPad.addEventListener('pointerup', (e) => {
      if (e.pointerId === this.wheelPointerId) release();
    });
    this.wheelPad.addEventListener('pointercancel', (e) => {
      if (e.pointerId === this.wheelPointerId) release();
    });
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      this.callbacks.onInteract?.();
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        if (code === 'KeyG') this.callbacks.onToggleTx?.();
        if (code === 'KeyC') this.callbacks.onCycleCam?.();
        if (code === 'KeyE') this.shiftQueue.up = true;
        if (code === 'KeyQ') this.shiftQueue.down = true;
        if (code === 'KeyR') this.callbacks.onReset?.();
      }
      this.keys.add(code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touchBrake = 0;
      this.touchGas = 0;
      this.touchHandbrake = false;
      this.touchReverse = false;
      this.wheelHeld = false;
      this.brakePointerId = null;
      this.gasPointerId = null;
      this.hbPointerId = null;
      this.revPointerId = null;
      this.wheelPointerId = null;
      this.wheelPrevAngle = null;
      this.revEl?.classList.remove('active');
      this.hbEl?.classList.remove('active');
    });
  }

  resetWheel() {
    this.wheelAngleDeg = 0;
    this.wheelHeld = false;
    this.wheelPrevAngle = null;
  }

  readInput(autoTx) {
    const keyGas = (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ? 1 : 0;
    const keyBrake = (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ? 1 : 0;
    let keySteer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) keySteer += 1; // +1 = LEFT
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) keySteer -= 1; // -1 = RIGHT
    const keyHb = this.keys.has('Space');
    const keyRev = this.keys.has('KeyB') || this.keys.has('ShiftLeft');

    const shiftUp = this.shiftQueue.up;
    const shiftDown = this.shiftQueue.down;
    this.shiftQueue.up = false;
    this.shiftQueue.down = false;

    return {
      throttle: Math.max(this.touchGas, keyGas),
      brake: Math.max(this.touchBrake, keyBrake),
      handbrake: this.touchHandbrake || keyHb,
      reverseBtn: this.touchReverse || keyRev,
      wheelHeld: this.wheelHeld,
      wheelAngleDeg: this.wheelAngleDeg,
      keySteer,
      shiftUp,
      shiftDown,
      autoTransmission: autoTx,
    };
  }

  /**
   * Synchronizes the on-screen steering wheel SVG with the physics wheel angle
   * (so releasing the wheel visibly unwinds back to center via caster torque!).
   */
  syncVisual(actualWheelAngleDeg) {
    if (!this.wheelHeld) {
      this.wheelAngleDeg = actualWheelAngleDeg;
    }
    if (this.wheelSvg) {
      this.wheelSvg.style.transform = `rotate(${-actualWheelAngleDeg.toFixed(1)}deg)`;
    }
    if (this.wheelDegLabel) {
      const rounded = Math.round(actualWheelAngleDeg);
      if (Math.abs(rounded) < 3) {
        this.wheelDegLabel.textContent = '0°';
      } else {
        this.wheelDegLabel.textContent = rounded > 0 ? `L ${rounded}°` : `R ${Math.abs(rounded)}°`;
      }
    }
  }
}
