/**
 * TOUGE RUSH - Initial D-inspired Vehicle Dynamics & Physics Engine.
 *
 * Fixed-timestep (1/120s) weight-transfer + Pacejka-inspired lateral tire model:
 *   - Downhill gravity momentum
 *   - Longitudinal weight transfer (braking loads front, unloads rear for hairpin entry)
 *   - Progressive drift breakaway with counter-steer assistance for keyboard drivability
 *   - Handbrake tail-kick
 *   - Inside gutter hook ("溝落とし") centripetal bonus
 *   - Smooth guardrail deflection without snagging
 *
 * Coordinate convention matches track.js:
 *   - Car faces +Z when yaw = 0
 *   - forward = (sin(yaw), 0, cos(yaw))
 *   - left    = (cos(yaw), 0, -sin(yaw))
 *   - right   = (-cos(yaw), 0, sin(yaw))
 *   - Positive steer (A / ArrowLeft) increases yaw (turns LEFT)
 */

const FIXED_DT = 1 / 120;
const GRAVITY = 9.81;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function pacejkaCurve(slip, peak, stiffness = 4.2, shape = 1.45) {
  return peak * Math.sin(shape * Math.atan(stiffness * slip));
}

function torqueCurveNormalized(rpmNorm) {
  // Smooth JDM-flavored torque curve peaking around 65–82% RPM.
  if (rpmNorm < 0.12) return 0.52;
  if (rpmNorm < 0.65) {
    const t = (rpmNorm - 0.12) / 0.53;
    return 0.52 + 0.48 * Math.sin(t * Math.PI * 0.5);
  }
  if (rpmNorm < 0.86) {
    return 1.0 - (rpmNorm - 0.65) * 0.18;
  }
  const over = (rpmNorm - 0.86) / 0.18;
  return clamp(0.96 - over * 0.42, 0.35, 0.96);
}

export class CarPhysics {
  constructor(track, spec) {
    this.track = track;
    this.spec = spec;
    this.resetToSlot(0);
  }

  setSpec(spec) {
    this.spec = spec;
  }

  setTrack(track) {
    this.track = track;
    this.resetToSlot(0);
  }

  applyTrafficCollision(res) {
    if (!res || !res.hit) return;
    this.x += res.pushX;
    this.z += res.pushZ;
    this.vx = res.newVx;
    this.vz = res.newVz;
    this.yawRate *= 0.35;

    // Keep player inside outer curbs after separation
    const post = this.track.query({ x: this.x, z: this.z }, this.trackSample ? this.trackSample.index : -1);
    const maxLat = this.track.halfWidth - 0.96;
    if (Math.abs(post.lateral) > maxLat) {
      const sign = Math.sign(post.lateral);
      const pen = Math.abs(post.lateral) - maxLat;
      this.x -= post.right.x * sign * pen;
      this.z -= post.right.z * sign * pen;
      post.lateral = sign * maxLat;
    }
    this.trackSample = post;
    this.y = post.height;
    this.speedMs = Math.hypot(this.vx, this.vz);
    this.speedKmh = this.speedMs * 3.6;
  }

  /**
   * Lag-safe player-to-player collision using 2 overlapping circles per car
   * along its longitudinal axis (offset = ±1.15m, radius = 0.94m).
   * Returns { hit, strength, impactPos }.
   */
  resolvePlayerCollision(remoteStates) {
    const out = { hit: false, strength: 0, impactPos: null };
    if (!remoteStates || remoteStates.size === 0) return out;

    const offset = 1.15;
    const radius = 0.94;
    const minDist = radius * 2;
    const pSin = Math.sin(this.yaw);
    const pCos = Math.cos(this.yaw);
    const pCircles = [
      { x: this.x + pSin * offset, z: this.z + pCos * offset, sign: 1 },
      { x: this.x - pSin * offset, z: this.z - pCos * offset, sign: -1 },
    ];

    let hitAny = false;
    let maxStrength = 0;
    let lastImpact = null;

    for (const st of remoteStates.values()) {
      if (!st || !Number.isFinite(st.x) || !Number.isFinite(st.z) || !Number.isFinite(st.yaw)) {
        continue;
      }
      // Fast broadphase
      if (Math.hypot(this.x - st.x, this.z - st.z) > 7.5) continue;

      const rSin = Math.sin(st.yaw);
      const rCos = Math.cos(st.yaw);
      const rCircles = [
        { x: st.x + rSin * offset, z: st.z + rCos * offset },
        { x: st.x - rSin * offset, z: st.z - rCos * offset },
      ];

      let bestPen = 0;
      let bestNx = 0;
      let bestNz = 0;
      let bestSign = 0;
      let bestIx = 0;
      let bestIz = 0;

      for (const pc of pCircles) {
        for (const rc of rCircles) {
          const dx = pc.x - rc.x;
          const dz = pc.z - rc.z;
          const dist = Math.hypot(dx, dz);
          if (dist < minDist) {
            const pen = minDist - dist;
            if (pen > bestPen) {
              bestPen = pen;
              if (dist > 0.001) {
                bestNx = dx / dist;
                bestNz = dz / dist;
              } else {
                // Degenerate exact overlap: push laterally off car axis
                bestNx = pCos;
                bestNz = -pSin;
              }
              bestSign = pc.sign;
              bestIx = (pc.x + rc.x) * 0.5;
              bestIz = (pc.z + rc.z) * 0.5;
            }
          }
        }
      }

      if (bestPen > 0) {
        hitAny = true;
        const sep = bestPen * 0.65 + 0.04;
        this.x += bestNx * sep;
        this.z += bestNz * sep;

        const rvx = Number.isFinite(st.vx) ? st.vx : 0;
        const rvz = Number.isFinite(st.vz) ? st.vz : 0;
        const relVx = this.vx - rvx;
        const relVz = this.vz - rvz;
        const vn = relVx * bestNx + relVz * bestNz;

        if (vn < 0) {
          const j = clamp(-(1 + 0.35) * vn * 0.52, 0, 14.0);
          this.vx += bestNx * j;
          this.vz += bestNz * j;
          // Mild rubbing scrub so side-by-side contact feels weighty
          this.vx *= 0.96;
          this.vz *= 0.96;

          // Gentle off-center yaw nudge depending on front vs rear contact
          const sideDot = bestNx * pCos + bestNz * (-pSin); // +1 pushed LEFT
          const yawNudge = clamp(sideDot * bestSign * 0.18 * (j / 8.0), -0.55, 0.55);
          this.yawRate = clamp(this.yawRate + yawNudge, -2.55, 2.55);
        }

        const strength = clamp(Math.abs(vn) / 16, 0.2, 1.0);
        if (strength > maxStrength) {
          maxStrength = strength;
          lastImpact = { x: bestIx, y: this.y + 0.65, z: bestIz };
        }
      }
    }

    if (hitAny) {
      if (this.track.isFreeRoam && this.track.freeRoamBounds) {
        const b = this.track.freeRoamBounds;
        this.x = clamp(this.x, b.minX, b.maxX);
        this.z = clamp(this.z, b.minZ, b.maxZ);
        this.y = 0;
        this.trackSample = this.track.query({ x: this.x, z: this.z }, this.trackSample ? this.trackSample.index : -1);
      } else {
        // Never let a rival shove the player outside guardrails/curbs
        const post = this.track.query({ x: this.x, z: this.z }, this.trackSample ? this.trackSample.index : -1);
        const maxLat = this.track.halfWidth - 0.96;
        if (Math.abs(post.lateral) > maxLat) {
          const sign = Math.sign(post.lateral);
          const pen = Math.abs(post.lateral) - maxLat;
          this.x -= post.right.x * sign * pen;
          this.z -= post.right.z * sign * pen;
          post.lateral = sign * maxLat;
        }
        this.trackSample = post;
        this.y = post.height;
      }
      this.speedMs = Math.hypot(this.vx, this.vz);
      this.speedKmh = this.speedMs * 3.6;

      out.hit = true;
      out.strength = maxStrength;
      out.impactPos = lastImpact;
    }

    return out;
  }

  resetToSlot(slotIndex = 0) {
    const grid = this.track.getGridTransform(slotIndex);
    this.x = grid.x;
    this.y = grid.y;
    this.z = grid.z;
    this.yaw = grid.yaw;
    this.vx = 0;
    this.vz = 0;
    this.yawRate = 0;
    this.steerAngle = 0;
    this.steerInputSmoothed = 0;
    this.wheelAngleDeg = 0; // -360 (full RIGHT) .. +360 (full LEFT)
    this.rpm = this.spec.idleRpm;
    this.gear = 1; // -1 = R, 1..6
    this.speedMs = 0;
    this.speedKmh = 0;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.slipAngle = 0;
    this.driftIntensity = 0;
    this.isDrifting = false;
    this.gutterHook = false;
    this.braking = false;
    this.handbraking = false;
    this.pitch = 0;
    this.roll = 0;
    this.wheelSpin = 0;
    this.shiftCooldown = 0;
    this.longAccel = 0;
    this.latAccel = 0;
    this.accum = 0;
    this.trackSample = this.track.query({ x: this.x, z: this.z }, grid.sampleIndex);
    this.progress = (this.track.isClosedLoop && !this.track.isFreeRoam) ? 0 : this.trackSample.progress;
    this.lapTime = 0;
    this.sectorTimes = [null, null];
    this.finished = false;
    this.finishTime = null;
    this.wrongWay = false;
    this.wallImpact = 0;
    this.lastImpactPos = null;
    this.boostTimer = 0;
    this.clutch = 0;
    this.prevClutchEngage = 1;
    this.clutchKickTimer = 0;
    this.clutchWarningTimer = 0;
    this.currentLap = 1;
    this.totalLaps = this.track.totalLaps || 1;
    this.lapCheckpoint = 0;
    this.lapTimes = [];
    this.currentLapStart = 0;
  }

  triggerNearMissBoost() {
    this.boostTimer = 1.35;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    this.vx += sinY * 2.6;
    this.vz += cosY * 2.6;
    const spd = Math.hypot(this.vx, this.vz);
    if (spd > 64) {
      const s = 64 / spd;
      this.vx *= s;
      this.vz *= s;
    }
    this.speedMs = Math.hypot(this.vx, this.vz);
    this.speedKmh = this.speedMs * 3.6;
  }

  resetOnTrack() {
    const s = this.trackSample ? this.trackSample.s : this.track.startS;
    const sp = this.track.sampleAtS(s);
    this.x = sp.pos.x;
    this.y = sp.pos.y;
    this.z = sp.pos.z;
    this.yaw = sp.yaw;
    this.vx = 0;
    this.vz = 0;
    this.yawRate = 0;
    this.steerAngle = 0;
    this.steerInputSmoothed = 0;
    this.wheelAngleDeg = 0;
    this.gear = 1;
    this.rpm = this.spec.idleRpm;
    this.speedMs = 0;
    this.speedKmh = 0;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.slipAngle = 0;
    this.driftIntensity = 0;
    this.isDrifting = false;
    this.gutterHook = false;
    this.pitch = 0;
    this.roll = 0;
    this.longAccel = 0;
    this.latAccel = 0;
    this.wrongWay = false;
    this.boostTimer = 0;
    this.clutch = 0;
    this.prevClutchEngage = 1;
    this.clutchKickTimer = 0;
    this.clutchWarningTimer = 0;
    this.trackSample = this.track.query({ x: this.x, z: this.z }, sp.index);
  }

  /**
   * Step simulation by dt seconds.
   * Returns events: { wallImpact, impactPos, sectorReached, lapCompleted, justFinished, shiftResult }
   */
  step(dt, input, options = {}) {
    const clampedDt = Math.min(dt, 0.05);
    const locked = Boolean(options.locked);
    const timingActive = Boolean(options.timingActive);
    const autoTx = input.autoTransmission !== false;
    const clutchIn = clamp(input.clutch || 0, 0, 1);

    const events = {
      wallImpact: 0,
      impactPos: null,
      sectorReached: -1,
      lapCompleted: 0,
      justFinished: false,
      shiftResult: null,
    };

    // Never leave AT stuck in Neutral when switching from MT -> AT
    if (autoTx && this.gear === 0) {
      this.gear = 1;
    }

    // Handle one-shot manual shift requests (H-pattern targetGear or Q/E fallback) outside fixed substep.
    if (!autoTx && !locked) {
      if (input.targetGear !== null && input.targetGear !== undefined) {
        const req = clamp(Math.round(input.targetGear), -1, this.spec.gearRatios.length);
        if (req !== this.gear) {
          if (req === 0) {
            this.gear = 0;
            this.shiftCooldown = 0.08;
            events.shiftResult = 'ok';
          } else if (clutchIn > 0.30) {
            if (req === -1 && this.forwardSpeed > 2.5) {
              events.shiftResult = 'too_fast_rev';
            } else {
              this.gear = req;
              this.shiftCooldown = 0.10;
              events.shiftResult = 'ok';
            }
          } else {
            this.clutchWarningTimer = 1.25;
            events.shiftResult = 'need_clutch';
          }
        }
      } else if (input.shiftUp || input.shiftDown) {
        if (clutchIn > 0.30) {
          if (input.shiftUp && this.gear < this.spec.gearRatios.length) {
            this.gear = this.gear <= 0 ? 1 : this.gear + 1;
            this.shiftCooldown = 0.12;
            events.shiftResult = 'ok';
          } else if (input.shiftDown && this.gear > -1) {
            if (this.gear > 1) {
              this.gear -= 1;
              this.shiftCooldown = 0.12;
              events.shiftResult = 'ok';
            } else if (this.gear === 1 && this.forwardSpeed < 2.2) {
              this.gear = -1;
              this.shiftCooldown = 0.12;
              events.shiftResult = 'ok';
            } else if (this.gear === 0) {
              this.gear = 1;
              this.shiftCooldown = 0.12;
              events.shiftResult = 'ok';
            }
          }
        } else {
          this.clutchWarningTimer = 1.25;
          events.shiftResult = 'need_clutch';
        }
      }
    }

    this.accum += clampedDt;
    let steps = 0;
    while (this.accum >= FIXED_DT && steps < 10) {
      this._substep(FIXED_DT, input, locked, timingActive, events);
      this.accum -= FIXED_DT;
      steps++;
    }

    return events;
  }

  _substep(dt, input, locked, timingActive, events) {
    const spec = this.spec;
    const throttle = clamp(input.throttle || 0, 0, 1);
    const brakeInput = clamp(input.brake || 0, 0, 1);
    const wheelHeld = Boolean(input.wheelHeld);
    const targetWheelDeg = clamp(input.wheelAngleDeg || 0, -360, 360);
    const keySteer = clamp(input.keySteer || 0, -1, 1);
    const handbrake = Boolean(input.handbrake);
    const reverseBtn = Boolean(input.reverseBtn);
    const autoTx = input.autoTransmission !== false;
    const clutchInput = autoTx ? 0 : clamp(input.clutch || 0, 0, 1);
    const clutchEngage = autoTx ? 1.0 : clamp(1 - (clutchInput - 0.12) / 0.68, 0, 1);
    this.clutch = clutchInput;

    this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);
    this.clutchWarningTimer = Math.max(0, this.clutchWarningTimer - dt);
    this.clutchKickTimer = Math.max(0, this.clutchKickTimer - dt);

    // Locked on starting grid during countdown — allow free revving & dry steering!
    if (locked) {
      this.vx = 0;
      this.vz = 0;
      this.yawRate = 0;
      this.speedMs = 0;
      this.speedKmh = 0;
      this.forwardSpeed = 0;
      this.lateralSpeed = 0;
      this.driftIntensity = 0;
      this.isDrifting = false;
      this.braking = brakeInput > 0.1 || handbrake;
      this.handbraking = handbrake;
      const targetRpm = throttle > 0.05
        ? spec.idleRpm + (spec.redlineRpm * 0.94 - spec.idleRpm) * throttle
        : spec.idleRpm;
      this.rpm += (targetRpm - this.rpm) * clamp(dt * (throttle > 0.05 ? 8.5 : 5.5), 0, 1);
      const targetPitch = throttle > 0.2 ? -0.014 : 0;
      this.pitch += (targetPitch - this.pitch) * dt * 10;
      if (wheelHeld) {
        this.wheelAngleDeg = targetWheelDeg;
      } else if (Math.abs(keySteer) > 0.01) {
        this.wheelAngleDeg = clamp(this.wheelAngleDeg + keySteer * 420 * dt, -360, 360);
      }
      const norm = clamp(this.wheelAngleDeg / 360, -1, 1);
      const shaped = Math.sign(norm) * (0.55 * Math.abs(norm) + 0.45 * norm * norm);
      this.steerInputSmoothed = shaped;
      this.steerAngle = shaped * spec.maxSteerAngle;
      return;
    }

    const sample = this.track.query(
      { x: this.x, z: this.z },
      this.trackSample ? this.trackSample.index : -1,
    );
    this.trackSample = sample;

    // Car local frame vectors (+Z forward, +left = (cos, 0, -sin))
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const fx = sinY;
    const fz = cosY;
    const lx = cosY;
    const lz = -sinY;

    // Local velocities: vFwd > 0 moving forward, vLeft > 0 moving LEFT
    const vFwd = this.vx * fx + this.vz * fz;
    const vLeft = this.vx * lx + this.vz * lz;
    const speed = Math.hypot(vFwd, vLeft);

    // Realistic Steering Wheel (±360° lock-to-lock) + Self-Aligning Caster Torque!
    if (wheelHeld) {
      // Direct 1:1 tracking while finger is gripping the wheel
      this.wheelAngleDeg = targetWheelDeg;
    } else if (Math.abs(keySteer) > 0.01) {
      // Keyboard fallback turns the virtual wheel realistically
      this.wheelAngleDeg = clamp(this.wheelAngleDeg + keySteer * 420 * dt, -360, 360);
    } else if (speed >= 0.4) {
      // Self-aligning caster torque: stays put when stopped, unwinds faster with speed,
      // and naturally counter-steers toward the slide vector during forward drifts (never in reverse).
      const bodySlipNow = Math.atan2(vLeft, Math.max(Math.abs(vFwd), 1.5));
      const targetDeg = (vFwd > 5.0 && Math.abs(bodySlipNow) > 0.06)
        ? clamp(bodySlipNow * (180 / Math.PI) * 3.4, -270, 270)
        : 0;
      const returnRate = clamp(speed * 18.0, 0, 560); // deg/sec
      const diff = targetDeg - this.wheelAngleDeg;
      const maxStep = returnRate * dt;
      if (Math.abs(diff) <= maxStep) {
        this.wheelAngleDeg = targetDeg;
      } else {
        this.wheelAngleDeg += Math.sign(diff) * maxStep;
      }
    }

    const normWheel = clamp(this.wheelAngleDeg / 360, -1, 1);
    // Progressive sports-rack response: smooth around center, quick in deep hairpins
    const shaped = Math.sign(normWheel) * (0.55 * Math.abs(normWheel) + 0.45 * normWheel * normWheel);
    // Gentle high-speed rack weight/limit only above ~120 km/h
    const maxAngleNow = spec.maxSteerAngle * clamp(1.05 - speed * 0.006, 0.58, 1.0);
    this.steerInputSmoothed = shaped;
    this.steerAngle = shaped * maxAngleNow;

    // Determine effective throttle/brake/reverse intent.
    // Holding Brake strictly brakes & holds the car stopped (NEVER shifts into Reverse!).
    let effThrottle = throttle;
    let effBrake = brakeInput;
    if (autoTx) {
      if (reverseBtn) {
        if (vFwd > 0.6) {
          // Brake smoothly before engaging Reverse
          effThrottle = 0;
          effBrake = 1.0;
        } else {
          this.gear = -1;
          effThrottle = 0.85;
          effBrake = 0;
        }
      } else if (this.gear === -1) {
        if (throttle > 0.03) {
          // Immediately return to Drive (1st) when Gas is pressed at ANY reverse speed!
          this.gear = 1;
          if (vFwd < -0.4) {
            effThrottle = 0;
            effBrake = 1.0;
          } else {
            effThrottle = throttle;
            effBrake = 0;
          }
        } else {
          // Releasing BACK smoothly slows down and auto-returns to Drive (1st)
          effThrottle = 0;
          effBrake = Math.max(brakeInput, vFwd < -0.1 ? 0.55 : 0);
          if (vFwd > -0.35) {
            this.gear = 1;
          }
        }
      }
    }

    this.braking = (effBrake > 0.12 && vFwd > 0.6) || handbrake;
    this.handbraking = handbrake;

    // Gear ratio & RPM calculation (supports MT Neutral & Clutch free-revving).
    const gearRatio = this.gear === -1
      ? -3.45
      : this.gear === 0
        ? 0
        : spec.gearRatios[clamp(this.gear - 1, 0, spec.gearRatios.length - 1)];
    const wheelOmega = vFwd / spec.wheelRadius;
    const coupledRpm = Math.abs(wheelOmega * gearRatio * spec.finalDrive) * (60 / (Math.PI * 2));
    const freeRevRpm = spec.idleRpm + (spec.redlineRpm * 0.96 - spec.idleRpm) * effThrottle;
    let targetRpm;
    if (this.gear === 0 || clutchEngage < 0.05) {
      targetRpm = freeRevRpm;
    } else {
      const coupledTarget = Math.max(
        spec.idleRpm + effThrottle * 750,
        Math.min(spec.redlineRpm * 1.03, coupledRpm + effThrottle * 240),
      );
      targetRpm = freeRevRpm * (1 - clutchEngage) + coupledTarget * clutchEngage;
    }
    this.rpm += (targetRpm - this.rpm) * clamp(dt * 14, 0, 1);

    // Authentic Initial D Clutch-Kick drift initiation
    if (
      !autoTx
      && (clutchEngage - this.prevClutchEngage) > 0.25
      && this.rpm > spec.redlineRpm * 0.62
      && effThrottle > 0.45
      && speed > 5
      && this.gear >= 1
    ) {
      this.clutchKickTimer = 0.35;
    }
    this.prevClutchEngage = clutchEngage;

    // Automatic transmission shifting with hysteresis.
    if (autoTx && this.gear >= 1 && this.shiftCooldown <= 0) {
      if (this.rpm > spec.shiftUpRpm && this.gear < spec.gearRatios.length && vFwd > 6 && effThrottle > 0.1) {
        this.gear += 1;
        this.shiftCooldown = 0.28;
      } else if (this.rpm < spec.shiftDownRpm && this.gear > 1) {
        this.gear -= 1;
        this.shiftCooldown = 0.28;
      }
    }

    // Engine drive force + near-miss slipstream boost.
    const rpmNorm = clamp(this.rpm / spec.redlineRpm, 0, 1.04);
    const torqueMult = torqueCurveNormalized(rpmNorm);
    const redlineCut = this.rpm > spec.redlineRpm * 1.005 ? 0.12 : 1.0;
    const shiftCut = this.shiftCooldown > 0.12 ? 0.25 : 1.0;

    let driveForce = 0;
    if (this.gear !== 0 && clutchEngage >= 0.05 && effThrottle > 0.01) {
      const wheelTorque = spec.peakTorque * torqueMult * gearRatio * spec.finalDrive * 0.90;
      driveForce = (wheelTorque / spec.wheelRadius) * effThrottle * redlineCut * shiftCut * clutchEngage;
      // Scale reverse force down cleanly
      if (this.gear === -1) driveForce = clamp(driveForce, -6200, 0);
    }

    if (this.boostTimer > 0) {
      this.boostTimer = Math.max(0, this.boostTimer - dt);
      if (effThrottle > 0.2 && this.gear >= 1 && clutchEngage >= 0.05) {
        driveForce = driveForce * 1.26 + 1750;
      }
    }

    // Realistic Creep Phenomenon (クリープ現象):
    // AT: forward only (no runaway reverse creep when BACK is released).
    // MT: mild idle creep when clutch is engaged in 1st or R.
    if (!handbrake && effBrake < 0.08 && effThrottle < 0.05) {
      if (autoTx) {
        if (this.gear >= 1 && vFwd < 2.5) {
          driveForce += clamp((2.5 - vFwd) * 950, 0, 1650);
        }
      } else if (clutchEngage > 0.55) {
        if (this.gear === 1 && vFwd < 2.1) {
          driveForce += clamp((2.1 - vFwd) * 800, 0, 1300) * clutchEngage;
        } else if (this.gear === -1 && vFwd > -1.8) {
          driveForce -= clamp((vFwd + 1.8) * 750, 0, 1200) * clutchEngage;
        }
      }
    }

    // Engine braking off-throttle (decoupled in Neutral or when clutch is pressed).
    if (effThrottle < 0.05 && Math.abs(vFwd) > 2.7 && this.gear !== 0) {
      driveForce -= Math.sign(vFwd) * (240 + Math.abs(this.rpm) * 0.085) * clutchEngage;
    }

    // Braking & aerodynamic drag.
    const brakeForce = effBrake > 0.01 ? -Math.sign(vFwd || 1) * spec.brakeForce * effBrake : 0;
    const handbrakeDrag = handbrake && Math.abs(vFwd) > 0.5 ? -Math.sign(vFwd) * 5800 : 0;
    const dragForce = -spec.dragCoeff * 1.2 * vFwd * Math.abs(vFwd);
    const rollingRes = -Math.sign(vFwd) * 165 * Math.min(1, Math.abs(vFwd) / 2);

    // Downhill gravity component along car's forward direction.
    // Tangent points downhill (negative y); slope dot forward yields downhill push.
    const ft = sample.flatTangent || sample.tangent;
    const forwardSlopeY = sample.tangent.y * (fx * ft.x + fz * ft.z);
    const slopeForce = -spec.mass * GRAVITY * forwardSlopeY * 1.18;

    let totalLongForce = driveForce + brakeForce + handbrakeDrag + dragForce + rollingRes + slopeForce;
    // Holding brake/handbrake while stopped cleanly counters creep & downhill slope in any gear.
    if (Math.abs(vFwd) < 0.25 && effThrottle < 0.05 && (effBrake > 0.1 || handbrake)) {
      totalLongForce = 0;
    }

    const aLong = totalLongForce / spec.mass;

    // Dynamic longitudinal weight transfer: braking loads front (+), accel loads rear (+).
    const halfWb = spec.wheelbase * 0.5;
    const normalTotal = spec.mass * GRAVITY;
    const weightTransfer = (aLong * spec.cgHeight / spec.wheelbase) * spec.mass;
    const loadFront = clamp(normalTotal * spec.frontWeightBias - weightTransfer, normalTotal * 0.25, normalTotal * 0.78);
    const loadRear = clamp(normalTotal * (1 - spec.frontWeightBias) + weightTransfer, normalTotal * 0.22, normalTotal * 0.75);

    // Check Initial D inside gutter hook ("溝落とし").
    const inGutter = sample.gutterSide !== 0
      && (sample.lateral * sample.gutterSide) >= this.track.gutterInner
      && (sample.lateral * sample.gutterSide) <= this.track.gutterOuter
      && speed > 8;
    this.gutterHook = inGutter;
    const gutterGripBonus = inGutter ? 1.24 : 1.0;

    // Tire slip angles (positive yawRate turns LEFT, positive vLeft moves LEFT).
    const vFwdSafe = Math.max(Math.abs(vFwd), 2.2);
    const dirSign = vFwd >= -0.2 ? 1 : -1;

    // Front wheel velocity left component: vLeft + yawRate * halfWb
    const frontSlip = Math.atan2(vLeft + this.yawRate * halfWb, vFwdSafe) * dirSign - this.steerAngle;
    // Rear wheel velocity left component: vLeft - yawRate * halfWb
    const rearSlip = Math.atan2(vLeft - this.yawRate * halfWb, vFwdSafe) * dirSign;

    // Lateral grip modifiers: FR power-oversteer, handbrake tail-kick, AWD stability.
    const isFR = spec.drivetrain === 'FR';
    const powerOversteer = (isFR && effThrottle > 0.35 && Math.abs(this.steerAngle) > 0.08 && speed > 6)
      ? 1.0 - 0.20 * effThrottle
      : (spec.drivetrain === 'AWD' ? 1.06 : 1.0);
    const rearHandbrakeMult = handbrake ? 0.32 : 1.0;
    const clutchKickMult = this.clutchKickTimer > 0 ? (isFR ? 0.62 : 0.80) : 1.0;

    const frontPeak = loadFront * spec.frontGrip * gutterGripBonus;
    const rearPeak = loadRear * spec.rearGrip * gutterGripBonus * powerOversteer * rearHandbrakeMult * clutchKickMult;

    // Lateral forces (opposing slip angle, positive = pushes LEFT).
    const fLatFront = -pacejkaCurve(frontSlip, frontPeak, 4.4, 1.42);
    const fLatRear = -pacejkaCurve(rearSlip, rearPeak, 4.1, 1.38);

    // Total lateral force in car local frame (+LEFT).
    const fLatTotal = fLatFront * Math.cos(this.steerAngle) + fLatRear;
    const aLat = fLatTotal / spec.mass;

    // Yaw moment (positive increases yaw = turns LEFT).
    const inertia = spec.mass * (spec.wheelbase * spec.wheelbase) * 0.42;
    let yawTorque = fLatFront * Math.cos(this.steerAngle) * halfWb - fLatRear * halfWb;

    // Gentle drift damping & counter-steer assist so keyboard drifts stay silky & controllable.
    const bodySlip = Math.atan2(vLeft, Math.max(Math.abs(vFwd), 1.5));
    const isCounterSteering = Math.abs(bodySlip) > 0.09 && Math.sign(this.steerAngle) === Math.sign(bodySlip);
    const driftDamp = isCounterSteering ? 3.2 * spec.driftStability : 2.15 * spec.driftStability;
    yawTorque -= this.yawRate * inertia * driftDamp;

    // Integrate local velocities & yaw rate.
    let newVFwd = vFwd + aLong * dt;
    let newVLeft = vLeft + aLat * dt;
    let newYawRate = this.yawRate + (yawTorque / inertia) * dt;

    // Rock-solid, non-drifting kinematic reverse physics (prevents sign-inverted Pacejka spinout!)
    if (vFwd < -0.15 || (this.gear === -1 && newVFwd <= 0.05)) {
      newVFwd = Math.max(-9.0, vFwd + aLong * dt); // Cap reverse smoothly at ~32 km/h
      newVLeft = vLeft * Math.pow(0.001, dt); // Zero sideways drift in reverse
      const targetYawRate = (newVFwd / spec.wheelbase) * Math.tan(this.steerAngle);
      newYawRate = this.yawRate + (targetYawRate - this.yawRate) * clamp(dt * 18, 0, 1);
    } else if (speed < 2.2) {
      // Clean low-speed bicycle fallback to avoid jitter at parking speeds.
      newVLeft *= Math.pow(0.02, dt);
      const targetYawRate = (newVFwd / spec.wheelbase) * Math.tan(this.steerAngle);
      newYawRate += (targetYawRate - newYawRate) * clamp(dt * 12, 0, 1);
    }

    // Clamp extreme angular velocity for anti-spin-out playability.
    newYawRate = clamp(newYawRate, -2.55, 2.55);

    // Only snap near-zero velocity when actively holding brake/handbrake so AT creep launches smoothly.
    if ((effBrake > 0.08 || handbrake) && Math.abs(newVFwd) < 0.16) newVFwd = 0;
    if (Math.abs(newVLeft) < 0.05 && Math.abs(newYawRate) < 0.05) newVLeft = 0;

    // Integrate world state.
    if (!Number.isFinite(newVFwd)) newVFwd = 0;
    if (!Number.isFinite(newVLeft)) newVLeft = 0;
    if (!Number.isFinite(newYawRate)) newYawRate = 0;

    this.yaw += newYawRate * dt;
    this.yawRate = newYawRate;

    const nSin = Math.sin(this.yaw);
    const nCos = Math.cos(this.yaw);
    this.vx = newVFwd * nSin + newVLeft * nCos;
    this.vz = newVFwd * nCos - newVLeft * nSin;

    this.x += this.vx * dt;
    this.z += this.vz * dt;

    if (!Number.isFinite(this.x) || !Number.isFinite(this.z) || !Number.isFinite(this.yaw)) {
      this.resetOnTrack();
      return;
    }

    // Re-query track for height & boundary collision.
    const post = this.track.query({ x: this.x, z: this.z }, sample.index);

    if (this.track.isFreeRoam && this.track.freeRoamBounds) {
      // Vast Free-Roam Circuit: drive ANYWHERE inside outer concrete walls (ignore white lines/curbs!)
      const b = this.track.freeRoamBounds;
      let hitWall = false;
      let impactStrength = 0;
      let ix = this.x;
      let iz = this.z;

      if (this.x < b.minX) {
        this.x = b.minX;
        if (this.vx < 0) {
          impactStrength = Math.max(impactStrength, Math.abs(this.vx));
          this.vx = Math.min(0.95, 0.45 + Math.abs(this.vx) * 0.05);
          this.vz *= Math.pow(0.62, dt);
          this.yawRate *= 0.6;
          hitWall = true;
          ix = b.minX - 0.85;
        }
      } else if (this.x > b.maxX) {
        this.x = b.maxX;
        if (this.vx > 0) {
          impactStrength = Math.max(impactStrength, Math.abs(this.vx));
          this.vx = -Math.min(0.95, 0.45 + Math.abs(this.vx) * 0.05);
          this.vz *= Math.pow(0.62, dt);
          this.yawRate *= 0.6;
          hitWall = true;
          ix = b.maxX + 0.85;
        }
      }

      if (this.z < b.minZ) {
        this.z = b.minZ;
        if (this.vz < 0) {
          impactStrength = Math.max(impactStrength, Math.abs(this.vz));
          this.vz = Math.min(0.95, 0.45 + Math.abs(this.vz) * 0.05);
          this.vx *= Math.pow(0.62, dt);
          this.yawRate *= 0.6;
          hitWall = true;
          iz = b.minZ - 0.85;
        }
      } else if (this.z > b.maxZ) {
        this.z = b.maxZ;
        if (this.vz > 0) {
          impactStrength = Math.max(impactStrength, Math.abs(this.vz));
          this.vz = -Math.min(0.95, 0.45 + Math.abs(this.vz) * 0.05);
          this.vx *= Math.pow(0.62, dt);
          this.yawRate *= 0.6;
          hitWall = true;
          iz = b.maxZ + 0.85;
        }
      }

      if (hitWall && impactStrength > 1.8) {
        events.wallImpact = Math.max(events.wallImpact, clamp(impactStrength / 14, 0.18, 1.0));
        events.impactPos = { x: ix, y: 0.55, z: iz };
      }

      this.trackSample = post;
      this.y = 0;
    } else {
      const maxLat = this.track.halfWidth - 0.96;

      if (Math.abs(post.lateral) > maxLat) {
        const sign = Math.sign(post.lateral);
        const pen = Math.abs(post.lateral) - maxLat;
        this.x -= post.right.x * sign * pen;
        this.z -= post.right.z * sign * pen;

        const rft = post.flatTangent || post.tangent;
        const vt0 = this.vx * rft.x + this.vz * rft.z;
        const vn = this.vx * post.right.x + this.vz * post.right.z;

        if (vn * sign > 0) {
          const impactStrength = Math.abs(vn);
          // Smooth dt-scaled rail-scrape friction so the car grinds forward along the guardrail instead of sticking!
          let vt = vt0 * Math.pow(0.62, dt);
          if (impactStrength > 5.0) {
            // Modest one-time scrub only on sharp oblique impacts
            vt *= clamp(1.0 - (impactStrength - 5.0) * 0.015, 0.86, 1.0);
          }
          // Gentle inward separation avoids wall-bouncing traps
          const vnOut = -sign * Math.min(0.95, 0.45 + impactStrength * 0.05);
          this.vx = rft.x * vt + post.right.x * vnOut;
          this.vz = rft.z * vt + post.right.z * vnOut;
          this.yawRate *= 0.6;

          if (impactStrength > 1.8) {
            events.wallImpact = Math.max(events.wallImpact, clamp(impactStrength / 14, 0.18, 1.0));
            events.impactPos = {
              x: this.x + post.right.x * sign * 0.85,
              y: post.height + 0.55,
              z: this.z + post.right.z * sign * 0.85,
            };
            this.wallImpact = events.wallImpact;
            this.lastImpactPos = events.impactPos;
          } else if (Math.abs(vt) > 7.5) {
            // Continuous subtle grind sparks while sliding fast along the rail
            events.wallImpact = Math.max(events.wallImpact, 0.22);
            events.impactPos = {
              x: this.x + post.right.x * sign * 0.85,
              y: post.height + 0.55,
              z: this.z + post.right.z * sign * 0.85,
            };
          }
        }

        // Rail Self-Alignment: smoothly guide nose along the guardrail so you never get wedged nose-first
        const noseIntoWall = (nSin * post.right.x + nCos * post.right.z) * sign > 0.04;
        const vtNow = this.vx * rft.x + this.vz * rft.z;
        if (noseIntoWall && (effThrottle > 0.1 || Math.abs(vtNow) > 2.0)) {
          let dYaw = post.yaw - this.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          const alignRate = 1.8 + Math.min(3.4, Math.abs(vtNow) * 0.16);
          this.yaw += dYaw * Math.min(1, alignRate * dt);
          this.yawRate *= 0.6;
        }

        post.lateral = sign * maxLat;
      }

      // Easy Unstick Assist: steering away from the rail at low speed smoothly peels the car free
      if (
        Math.abs(post.lateral) >= maxLat - 0.14
        && speed < 4.5
        && (effThrottle > 0.1 || reverseBtn)
      ) {
        const sign = Math.sign(post.lateral);
        if (this.steerAngle * sign > 0.05) {
          this.x -= post.right.x * sign * 1.4 * dt;
          this.z -= post.right.z * sign * 1.4 * dt;
          this.yaw += this.steerAngle * 1.6 * dt;
        }
      }

      this.trackSample = post;
      this.y = post.height;
    }

    // Telemetry & feel metrics.
    this.forwardSpeed = newVFwd;
    this.lateralSpeed = newVLeft;
    this.speedMs = Math.hypot(newVFwd, newVLeft);
    this.speedKmh = this.speedMs * 3.6;
    this.wheelSpin += (newVFwd / spec.wheelRadius) * dt;
    this.slipAngle = Math.atan2(newVLeft, Math.max(Math.abs(newVFwd), 1.5));

    const slipAbs = Math.abs(this.slipAngle);
    this.driftIntensity = (newVFwd >= 0.8 && this.speedKmh > 26 && slipAbs > 0.14)
      ? clamp((slipAbs - 0.14) / 0.52, 0, 1)
      : 0;
    this.isDrifting = this.driftIntensity > 0.12;

    // Smooth visual body pitch & roll from accelerations.
    this.longAccel += (aLong - this.longAccel) * clamp(dt * 10, 0, 1);
    this.latAccel += (aLat - this.latAccel) * clamp(dt * 10, 0, 1);
    const targetPitch = clamp(-this.longAccel * 0.0042, -0.055, 0.055);
    const targetRoll = clamp(this.latAccel * 0.0052, -0.085, 0.085);
    this.pitch += (targetPitch - this.pitch) * clamp(dt * 10, 0, 1);
    this.roll += (targetRoll - this.roll) * clamp(dt * 10, 0, 1);

    // Wrong-way detection (disabled in Free-Roam Circuit so players can drive any direction freely!).
    const headingDot = nSin * post.tangent.x + nCos * post.tangent.z;
    this.wrongWay = !this.track.isFreeRoam && this.speedKmh > 12 && headingDot < -0.35;

    // Progress, sectors, laps & finish line detection.
    if (this.track.isFreeRoam) {
      this.progress = post.progress;
      if (timingActive && !this.finished) {
        this.lapTime += dt;
      }
    } else if (this.track.isClosedLoop) {
      const L = Math.max(1, this.track.totalLength);
      const lapS = ((post.s - this.track.startS) % L + L) % L;
      if (timingActive && !this.finished) {
        this.lapTime += dt;
        if (this.lapCheckpoint === 0 && lapS >= 0.25 * L && lapS < 0.55 * L) {
          this.lapCheckpoint = 1;
          this.sectorTimes[0] = this.lapTime - this.currentLapStart;
          events.sectorReached = 0;
        } else if (this.lapCheckpoint === 1 && lapS >= 0.58 * L && lapS < 0.85 * L) {
          this.lapCheckpoint = 2;
          this.sectorTimes[1] = this.lapTime - this.currentLapStart;
          events.sectorReached = 1;
        } else if (this.lapCheckpoint === 2 && lapS >= 0.85 * L) {
          this.lapCheckpoint = 3;
        } else if (this.lapCheckpoint === 3 && lapS < 0.18 * L) {
          this.lapTimes.push(this.lapTime - this.currentLapStart);
          this.currentLapStart = this.lapTime;
          this.sectorTimes = [null, null];
          if (this.currentLap < this.totalLaps) {
            events.lapCompleted = this.currentLap;
            this.currentLap += 1;
            this.lapCheckpoint = 0;
          } else {
            this.finished = true;
            this.finishTime = this.lapTime;
            events.justFinished = true;
          }
        }
      }
      if (this.finished) {
        this.progress = 1;
      } else {
        const lapFrac = (this.lapCheckpoint === 0 && lapS > 0.80 * L) ? 0 : clamp(lapS / L, 0, 0.999);
        this.progress = clamp(((this.currentLap - 1) + lapFrac) / this.totalLaps, 0, 0.999);
      }
    } else {
      this.progress = post.progress;
      if (timingActive && !this.finished) {
        this.lapTime += dt;
        for (let i = 0; i < this.track.sectorRatios.length; i++) {
          if (this.sectorTimes[i] === null && this.progress >= this.track.sectorRatios[i]) {
            this.sectorTimes[i] = this.lapTime;
            events.sectorReached = i;
          }
        }
        if (post.s >= this.track.finishS) {
          this.finished = true;
          this.finishTime = this.lapTime;
          events.justFinished = true;
        }
      }
    }
  }

  getNetworkSnapshot() {
    return {
      x: Math.round(this.x * 100) / 100,
      y: Math.round(this.y * 100) / 100,
      z: Math.round(this.z * 100) / 100,
      vx: Math.round(this.vx * 10) / 10,
      vz: Math.round(this.vz * 10) / 10,
      yaw: Math.round(this.yaw * 1000) / 1000,
      st: Math.round(this.steerAngle * 100) / 100,
      sp: Math.round(this.speedKmh * 10) / 10,
      rpm: Math.round(this.rpm),
      g: this.gear,
      b: this.braking ? 1 : 0,
      d: Math.round(this.driftIntensity * 100) / 100,
      p: Math.round(this.progress * 10000) / 10000,
      pt: Math.round(this.pitch * 1000) / 1000,
      rl: Math.round(this.roll * 1000) / 1000,
    };
  }
}
