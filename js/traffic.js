/**
 * TOUGE RUSH - Deterministic High-Density Civilian Traffic Manager (Cars & Motorcycles).
 * Supports Japanese left-hand 3+3 lane traffic:
 *   - Outbound (player direction, dir = +1): lateral = -8.9, -5.5, -2.1 (76 vehicles)
 *   - Oncoming (opposite direction, dir = -1): lateral = +2.1, +5.5, +8.9 (46 vehicles)
 * Uses shared geometries/materials, same-lane car-following (zero overlaps),
 * and 340m distance culling so 122 vehicles run cleanly at 60fps.
 */

const OUTBOUND_LANES = [-8.9, -5.5, -2.1];
const ONCOMING_LANES = [2.1, 5.5, 8.9];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createBeamTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, 'rgba(255,244,210,0.34)');
  grad.addColorStop(0.55, 'rgba(255,240,195,0.12)');
  grad.addColorStop(1, 'rgba(255,240,195,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(18, 128);
  ctx.lineTo(46, 128);
  ctx.lineTo(64, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

function createDotTexture(THREE, inner, outer) {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(24, 24, 2, 24, 24, 24);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 48, 48);
  return new THREE.CanvasTexture(canvas);
}

const VEHICLE_DIMS = {
  sedan: { halfW: 0.86, halfL: 2.15 },
  kei: { halfW: 0.76, halfL: 1.68 },
  van: { halfW: 0.88, halfL: 2.32 },
  motorcycle: { halfW: 0.42, halfL: 1.08 },
  scooter: { halfW: 0.40, halfL: 0.96 },
};

const CAR_COLORS = {
  sedan: [0xd1d5db, 0xeef1f5, 0x1f2937, 0x2f4368, 0xb8ad98, 0x6b2c2c],
  kei: [0xf4f4f6, 0x93c5fd, 0xd9c7a8, 0xb91c1c, 0x86a397],
  van: [0xeef2f6, 0xcbd5e1, 0x9ca3af],
  motorcycle: [0xdc2626, 0x2563eb, 0x16a34a, 0x1f2937, 0xf59e0b],
  scooter: [0xf8fafc, 0x38bdf8, 0x1e293b, 0xef4444],
};

function createSharedAssets(THREE) {
  const colorMats = new Map();
  const getBodyMat = (colorHex) => {
    let mat = colorMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.35 });
      colorMats.set(colorHex, mat);
    }
    return mat;
  };
  const helmetMats = new Map();
  const getHelmetMat = (colorHex) => {
    let mat = helmetMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.28, metalness: 0.3 });
      helmetMats.set(colorHex, mat);
    }
    return mat;
  };

  const makeWheelGeo = (r, w) => {
    const g = new THREE.CylinderGeometry(r, r, w, 10);
    g.rotateZ(Math.PI / 2);
    return g;
  };

  return {
    getBodyMat,
    getHelmetMat,
    darkMat: new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.8 }),
    glassMat: new THREE.MeshStandardMaterial({ color: 0x111a2a, roughness: 0.16, metalness: 0.8 }),
    jacketMat: new THREE.MeshStandardMaterial({ color: 0x262e3d, roughness: 0.85 }),
    boxMat: new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.6 }),
    headMat: new THREE.MeshBasicMaterial({ color: 0xfff5d4 }),
    tailMat: new THREE.MeshBasicMaterial({ color: 0xff2828 }),
    beamMat: new THREE.MeshBasicMaterial({
      map: createBeamTexture(THREE),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    tailGlowMat: new THREE.SpriteMaterial({
      map: createDotTexture(THREE, 'rgba(255,40,40,0.9)', 'rgba(255,20,20,0)'),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    carBeamGeo: (() => {
      const g = new THREE.PlaneGeometry(3.1, 14.4);
      g.rotateX(-Math.PI / 2);
      return g;
    })(),
    bikeBeamGeo: (() => {
      const g = new THREE.PlaneGeometry(1.5, 9.6);
      g.rotateX(-Math.PI / 2);
      return g;
    })(),
    carWheelGeo: makeWheelGeo(0.30, 0.22),
    bikeWheelGeo: makeWheelGeo(0.31, 0.13),
    scooterWheelGeo: makeWheelGeo(0.24, 0.13),
    bikeBarGeo: new THREE.BoxGeometry(0.72, 0.06, 0.06),
    bikeBoxGeo: new THREE.BoxGeometry(0.46, 0.38, 0.44),
    riderTorsoGeo: new THREE.BoxGeometry(0.40, 0.56, 0.32),
    helmetGeo: new THREE.SphereGeometry(0.17, 8, 6),
    bikeHeadGeo: (() => {
      const g = new THREE.CylinderGeometry(0.10, 0.10, 0.08, 8);
      g.rotateX(Math.PI / 2);
      return g;
    })(),
    bikeTailGeo: new THREE.BoxGeometry(0.18, 0.09, 0.06),
    carHeadGeo: new THREE.BoxGeometry(0.28, 0.14, 0.06),
    carTailGeo: new THREE.BoxGeometry(0.32, 0.15, 0.06),
    blinkGeo: new THREE.BoxGeometry(0.16, 0.12, 0.07),
    // Unit box cached for scaling chassis parts cleanly
    unitBoxGeo: new THREE.BoxGeometry(1, 1, 1),
  };
}

function buildTrafficMesh(THREE, type, colorHex, shared, isDay = false) {
  const root = new THREE.Group();
  const bodyMat = shared.getBodyMat(colorHex);
  const isBike = type === 'motorcycle' || type === 'scooter';

  let blinkMatL = null;
  let blinkMatR = null;

  if (isBike) {
    const isScooter = type === 'scooter';
    const wR = isScooter ? 0.24 : 0.31;
    const wGeo = isScooter ? shared.scooterWheelGeo : shared.bikeWheelGeo;
    const wf = new THREE.Mesh(wGeo, shared.darkMat);
    wf.position.set(0, wR, isScooter ? 0.68 : 0.76);
    const wr = new THREE.Mesh(wGeo, shared.darkMat);
    wr.position.set(0, wR, isScooter ? -0.64 : -0.72);
    root.add(wf, wr);

    const body = new THREE.Mesh(shared.unitBoxGeo, bodyMat);
    body.scale.set(isScooter ? 0.44 : 0.38, isScooter ? 0.56 : 0.42, isScooter ? 1.4 : 1.55);
    body.position.set(0, isScooter ? 0.58 : 0.66, 0);
    root.add(body);

    const bar = new THREE.Mesh(shared.bikeBarGeo, shared.darkMat);
    bar.position.set(0, isScooter ? 1.02 : 0.96, 0.48);
    root.add(bar);

    if (isScooter) {
      const box = new THREE.Mesh(shared.bikeBoxGeo, shared.boxMat);
      box.position.set(0, 1.02, -0.76);
      root.add(box);
    }

    const torso = new THREE.Mesh(shared.riderTorsoGeo, shared.jacketMat);
    torso.position.set(0, isScooter ? 1.16 : 1.14, isScooter ? -0.10 : -0.02);
    torso.rotation.x = isScooter ? 0.05 : 0.34;
    root.add(torso);

    const helmet = new THREE.Mesh(shared.helmetGeo, shared.getHelmetMat(isScooter ? 0xf3f4f6 : colorHex));
    helmet.position.set(0, isScooter ? 1.56 : 1.48, isScooter ? -0.05 : 0.14);
    root.add(helmet);

    const hl = new THREE.Mesh(shared.bikeHeadGeo, shared.headMat);
    hl.position.set(0, 0.86, isScooter ? 0.72 : 0.80);
    root.add(hl);

    const tl = new THREE.Mesh(shared.bikeTailGeo, shared.tailMat);
    tl.position.set(0, 0.78, isScooter ? -0.76 : -0.82);
    root.add(tl);

    const tGlow = new THREE.Sprite(shared.tailGlowMat);
    tGlow.position.set(0, 0.78, -0.92);
    tGlow.scale.set(0.85, 0.65, 1);
    root.add(tGlow);

    if (!isDay) {
      const beam = new THREE.Mesh(shared.bikeBeamGeo, shared.beamMat);
      beam.position.set(0, 0.06, 5.2);
      root.add(beam);
    }
  } else {
    blinkMatL = new THREE.MeshBasicMaterial({ color: 0x331900 });
    blinkMatR = new THREE.MeshBasicMaterial({ color: 0x331900 });

    const dims = VEHICLE_DIMS[type];
    const w = dims.halfW * 2;
    const l = dims.halfL * 2;
    const lowerH = type === 'van' ? 0.82 : type === 'kei' ? 0.68 : 0.56;
    const cabinH = type === 'van' ? 0.92 : type === 'kei' ? 0.82 : 0.52;
    const cabinL = type === 'van' ? l * 0.86 : type === 'kei' ? l * 0.76 : l * 0.54;
    const cabinZ = type === 'van' ? -0.18 : type === 'kei' ? -0.16 : -0.18;

    const lower = new THREE.Mesh(shared.unitBoxGeo, bodyMat);
    lower.scale.set(w, lowerH, l);
    lower.position.set(0, 0.28 + lowerH * 0.5, 0);
    root.add(lower);

    const cabin = new THREE.Mesh(shared.unitBoxGeo, shared.glassMat);
    cabin.scale.set(w * 0.90, cabinH, cabinL);
    cabin.position.set(0, 0.28 + lowerH + cabinH * 0.44, cabinZ);
    root.add(cabin);

    const roof = new THREE.Mesh(shared.unitBoxGeo, bodyMat);
    roof.scale.set(w * 0.90, 0.10, cabinL * 0.96);
    roof.position.set(0, 0.28 + lowerH + cabinH * 0.92, cabinZ);
    root.add(roof);

    const wzF = l * 0.31;
    const wzR = -l * 0.31;
    const wx = w * 0.47;
    [[-wx, wzF], [wx, wzF], [-wx, wzR], [wx, wzR]].forEach(([x, z]) => {
      const wm = new THREE.Mesh(shared.carWheelGeo, shared.darkMat);
      wm.position.set(x, 0.30, z);
      root.add(wm);
    });

    const hx = w * 0.34;
    [-hx, hx].forEach((x) => {
      const hl = new THREE.Mesh(shared.carHeadGeo, shared.headMat);
      hl.position.set(x, 0.58, l * 0.50);
      root.add(hl);

      const tl = new THREE.Mesh(shared.carTailGeo, shared.tailMat);
      tl.position.set(x, 0.62, -l * 0.50);
      root.add(tl);

      const tg = new THREE.Sprite(shared.tailGlowMat);
      tg.position.set(x, 0.62, -l * 0.55);
      tg.scale.set(0.95, 0.72, 1);
      root.add(tg);
    });

    const bl = new THREE.Mesh(shared.blinkGeo, blinkMatL);
    bl.position.set(w * 0.42, 0.62, -l * 0.51);
    const br = new THREE.Mesh(shared.blinkGeo, blinkMatR);
    br.position.set(-w * 0.42, 0.62, -l * 0.51);
    root.add(bl, br);

    if (!isDay) {
      const beam = new THREE.Mesh(shared.carBeamGeo, shared.beamMat);
      beam.position.set(0, 0.07, l * 0.5 + 7.2);
      root.add(beam);
    }
  }

  return { root, blinkMatL, blinkMatR };
}

export class TrafficManager {
  constructor(THREE, track, seed = 202612) {
    this.THREE = THREE;
    this.track = track;
    this.seed = seed >>> 0;
    this.group = new THREE.Group();
    this.vehicles = [];
    this.crossVehicles = [];
    this.nearMissIds = new Set();
    this.elapsed = 0;
    this.isDay = Boolean(track.isDaytime);
    this.shared = createSharedAssets(THREE);

    this._spawnInitialTraffic();
    this._spawnCrossTraffic();
  }

  _spawnInitialTraffic() {
    const rand = mulberry32(this.seed);
    const totalLen = this.track.totalLength;
    const minOutboundS = this.track.startS + 68;
    const pickType = () => {
      const r = rand();
      if (r < 0.34) return 'sedan';
      if (r < 0.52) return 'kei';
      if (r < 0.66) return 'van';
      if (r < 0.86) return 'motorcycle';
      return 'scooter';
    };

    const outboundCount = 76;
    const oncomingCount = 46;

    // Outbound vehicles across the 3 left lanes (anti-wall + min same-lane spacing)
    const outboundSlots = [];
    const step = (totalLen - minOutboundS - 65) / outboundCount;
    for (let i = 0; i < outboundCount; i++) {
      const baseS = minOutboundS + i * step + (rand() - 0.5) * (step * 0.42);
      let laneIdx = Math.floor(rand() * 3);

      // Keep >= 22m longitudinal gap inside same lane at spawn & avoid 3-wide walls within 20m
      const laneBusy = (li) => outboundSlots.some(
        (prev) => prev.laneIdx === li && Math.abs(baseS - prev.s) < 22,
      );
      if (laneBusy(laneIdx)) {
        const free = [0, 1, 2].filter((li) => !laneBusy(li));
        if (free.length > 0) laneIdx = free[Math.floor(rand() * free.length)];
      }
      const nearTwo = outboundSlots.filter((prev) => Math.abs(baseS - prev.s) < 20);
      if (nearTwo.length >= 2) {
        const used = new Set(nearTwo.map((p) => p.laneIdx));
        if (used.size === 2 && !used.has(laneIdx)) {
          laneIdx = nearTwo[0].laneIdx; // ensure at least 1 lane stays weaveable
        }
      }

      const type = pickType();
      const laneSpeeds = [
        [11.8, 15.6], // left lane (~42–56 km/h)
        [15.6, 19.8], // center lane (~56–71 km/h)
        [19.2, 23.2], // passing lane (~69–83 km/h)
      ];
      const [minSp, maxSp] = laneSpeeds[laneIdx];
      let baseSpeed = minSp + rand() * (maxSp - minSp);
      if (type === 'motorcycle') baseSpeed += 2.2;
      if (type === 'scooter') baseSpeed = Math.min(baseSpeed, 13.8);

      const colors = CAR_COLORS[type];
      const color = colors[Math.floor(rand() * colors.length)];
      const laneOffset = (type === 'motorcycle' || type === 'scooter')
        ? (rand() - 0.5) * 1.15
        : (rand() - 0.5) * 0.24;

      outboundSlots.push({
        id: `out_${i}`,
        type,
        dir: 1,
        laneIdx,
        lateral: OUTBOUND_LANES[laneIdx] + laneOffset,
        targetLateral: OUTBOUND_LANES[laneIdx] + laneOffset,
        s: baseS,
        speed: baseSpeed,
        baseSpeed,
        dims: VEHICLE_DIMS[type],
        lcTimer: 6 + rand() * 14,
        lcState: 'cruise',
        lcPhaseTime: 0,
        lcDir: 0,
        color,
      });
    }

    // Oncoming vehicles across the 3 right lanes (46 total)
    const oncomingSlots = [];
    const onStep = (totalLen - 90) / oncomingCount;
    for (let i = 0; i < oncomingCount; i++) {
      const s = 45 + i * onStep + (rand() - 0.5) * (onStep * 0.42);
      const laneIdx = Math.floor(rand() * 3);
      const type = pickType();
      const baseSpeed = (type === 'scooter' ? 12.0 : 14.8) + rand() * 6.8;
      const colors = CAR_COLORS[type];
      const color = colors[Math.floor(rand() * colors.length)];
      const laneOffset = (type === 'motorcycle' || type === 'scooter')
        ? (rand() - 0.5) * 1.0
        : (rand() - 0.5) * 0.22;
      oncomingSlots.push({
        id: `in_${i}`,
        type,
        dir: -1,
        laneIdx,
        lateral: ONCOMING_LANES[laneIdx] + laneOffset,
        targetLateral: ONCOMING_LANES[laneIdx] + laneOffset,
        s,
        speed: baseSpeed,
        baseSpeed,
        dims: VEHICLE_DIMS[type],
        lcTimer: 999,
        lcState: 'cruise',
        lcPhaseTime: 0,
        lcDir: 0,
        color,
      });
    }

    for (const v of [...outboundSlots, ...oncomingSlots]) {
      const built = buildTrafficMesh(this.THREE, v.type, v.color, this.shared, this.isDay);
      v.mesh = built.root;
      v.blinkMatL = built.blinkMatL;
      v.blinkMatR = built.blinkMatR;
      this.group.add(v.mesh);
      this.vehicles.push(v);
    }

    this._syncAllTransforms(null);
  }

  _spawnCrossTraffic() {
    if (!this.track.hasCrossTraffic || !this.track.intersections?.length) return;
    const rand = mulberry32(this.seed ^ 0x5f3759df);
    const pickType = () => {
      const r = rand();
      if (r < 0.36) return 'sedan';
      if (r < 0.56) return 'kei';
      if (r < 0.70) return 'van';
      if (r < 0.88) return 'motorcycle';
      return 'scooter';
    };

    for (const ix of this.track.intersections) {
      // Spawn 3 cross-street vehicles per 4-way intersection (alternating Left->Right / Right->Left)
      const count = 3;
      const basePhase = rand() * 144;
      for (let k = 0; k < count; k++) {
        const dirLat = k % 2 === 0 ? 1 : -1;
        const sOffset = dirLat > 0 ? 3.3 : -3.3;
        const crossLat = -72 + ((basePhase + k * 48 + rand() * 12) % 144);
        const type = pickType();
        const colors = CAR_COLORS[type];
        const color = colors[Math.floor(rand() * colors.length)];
        const speed = 9.5 + rand() * 5.0; // ~34–52 km/h

        const built = buildTrafficMesh(this.THREE, type, color, this.shared, this.isDay);
        const yaw = dirLat > 0
          ? Math.atan2(ix.right.x, ix.right.z)
          : Math.atan2(-ix.right.x, -ix.right.z);
        const cv = {
          id: `cross_${ix.id}_${k}`,
          ix,
          type,
          dirLat,
          sOffset,
          crossLat,
          speed,
          dims: VEHICLE_DIMS[type],
          yaw,
          x: 0,
          y: ix.pos.y,
          z: 0,
          mesh: built.root,
        };
        this.group.add(cv.mesh);
        this.crossVehicles.push(cv);
      }
    }
    this._syncCrossTransforms(null);
  }

  _syncCrossTransforms(focusS = null) {
    for (const cv of this.crossVehicles) {
      const ix = cv.ix;
      const visible = focusS == null || Math.abs(ix.s - focusS) < 340;
      cv.mesh.visible = visible;
      cv.x = ix.pos.x + ix.flatTangent.x * cv.sOffset + ix.right.x * cv.crossLat;
      cv.y = ix.pos.y;
      cv.z = ix.pos.z + ix.flatTangent.z * cv.sOffset + ix.right.z * cv.crossLat;
      if (visible) {
        cv.mesh.position.set(cv.x, cv.y, cv.z);
        cv.mesh.rotation.y = cv.yaw;
      }
    }
  }

  _syncAllTransforms(focusS = null) {
    for (const v of this.vehicles) {
      const visible = focusS == null || Math.abs(v.s - focusS) < 340;
      v.mesh.visible = visible;
      const sp = this.track.sampleAtS(v.s);
      const x = sp.pos.x + sp.right.x * v.lateral;
      const y = sp.pos.y;
      const z = sp.pos.z + sp.right.z * v.lateral;
      v.x = x;
      v.y = y;
      v.z = z;
      v.yaw = v.dir > 0 ? sp.yaw : sp.yaw + Math.PI;
      if (visible) {
        v.mesh.position.set(x, y, z);
        v.mesh.rotation.y = v.yaw;
      }
    }
  }

  _isLaneClear(self, targetLaneIdx) {
    const targetLat = OUTBOUND_LANES[targetLaneIdx];
    for (const other of this.vehicles) {
      if (other === self || other.dir !== 1) continue;
      if (Math.abs(other.lateral - targetLat) < 1.9 && Math.abs(other.s - self.s) < 22) {
        return false;
      }
    }
    return true;
  }

  update(dt, focusS = null) {
    this.elapsed += dt;
    const totalLen = this.track.totalLength;
    const blinkOn = Math.floor(this.elapsed * 4.2) % 2 === 0;

    // Same-lane car-following so high-density traffic never clips through itself
    for (const v of this.vehicles) {
      let desiredSpeed = v.baseSpeed;
      for (const other of this.vehicles) {
        if (other === v || other.dir !== v.dir) continue;
        if (Math.abs(other.lateral - v.lateral) >= 1.6) continue;
        const ds = (other.s - v.s) * v.dir;
        if (ds > 0 && ds < 19.0) {
          desiredSpeed = Math.min(desiredSpeed, other.speed * 0.96);
        }
      }
      const accelRate = desiredSpeed < v.speed ? 6.5 : 2.2;
      v.speed += (desiredSpeed - v.speed) * Math.min(1, dt * accelRate);

      v.s += v.dir * v.speed * dt;
      if (v.dir > 0 && v.s > totalLen - 35) {
        v.s = 20;
        this.nearMissIds.delete(v.id);
      } else if (v.dir < 0 && v.s < 20) {
        v.s = totalLen - 35;
        this.nearMissIds.delete(v.id);
      }

      // Telegraphed lane changes for outbound cars
      if (v.dir > 0 && v.blinkMatL && v.blinkMatR) {
        if (v.lcState === 'cruise') {
          v.lcTimer -= dt;
          if (v.lcTimer <= 0) {
            const candidate = v.laneIdx === 0 ? 1 : v.laneIdx === 2 ? 1 : (Math.sin(this.elapsed + v.s) > 0 ? 2 : 0);
            if (this._isLaneClear(v, candidate)) {
              v.lcState = 'signal';
              v.lcPhaseTime = 1.4;
              v.lcDir = candidate > v.laneIdx ? 1 : -1;
              v.nextLaneIdx = candidate;
            } else {
              v.lcTimer = 5.0;
            }
          }
          v.blinkMatL.color.setHex(0x331900);
          v.blinkMatR.color.setHex(0x331900);
        } else if (v.lcState === 'signal') {
          v.lcPhaseTime -= dt;
          const activeColor = blinkOn ? 0xffa800 : 0x331900;
          if (v.lcDir < 0) v.blinkMatL.color.setHex(activeColor);
          else v.blinkMatR.color.setHex(activeColor);

          if (v.lcPhaseTime <= 0) {
            if (this._isLaneClear(v, v.nextLaneIdx)) {
              v.lcState = 'move';
              v.lcPhaseTime = 2.0;
              v.startLat = v.lateral;
              v.targetLateral = OUTBOUND_LANES[v.nextLaneIdx];
              v.laneIdx = v.nextLaneIdx;
            } else {
              v.lcState = 'cruise';
              v.lcTimer = 6.0;
            }
          }
        } else if (v.lcState === 'move') {
          v.lcPhaseTime -= dt;
          const activeColor = blinkOn ? 0xffa800 : 0x331900;
          if (v.lcDir < 0) v.blinkMatL.color.setHex(activeColor);
          else v.blinkMatR.color.setHex(activeColor);

          const progress = Math.max(0, Math.min(1, 1 - v.lcPhaseTime / 2.0));
          const smooth = progress * progress * (3 - 2 * progress);
          v.lateral = v.startLat + (v.targetLateral - v.startLat) * smooth;

          if (v.lcPhaseTime <= 0) {
            v.lateral = v.targetLateral;
            v.lcState = 'cruise';
            v.lcTimer = 10 + (v.s % 12);
          }
        }
      }
    }

    this._syncAllTransforms(focusS);

    // Advance left/right cross-traffic cars & bikes through intersections
    for (const cv of this.crossVehicles) {
      cv.crossLat += cv.dirLat * cv.speed * dt;
      if (cv.dirLat > 0 && cv.crossLat > 72) {
        cv.crossLat = -72;
        this.nearMissIds.delete(cv.id);
      } else if (cv.dirLat < 0 && cv.crossLat < -72) {
        cv.crossLat = 72;
        this.nearMissIds.delete(cv.id);
      }
    }
    this._syncCrossTransforms(focusS);
  }

  checkPlayerCollision(physics) {
    const result = {
      hit: false,
      strength: 0,
      impactPos: null,
      pushX: 0,
      pushZ: 0,
      newVx: physics.vx,
      newVz: physics.vz,
      nearMiss: false,
      vehicleType: null,
    };

    const pHalfW = 0.88;
    const pHalfL = 2.15;
    const playerS = physics.trackSample ? physics.trackSample.s : 0;

    for (const v of this.vehicles) {
      if (Math.abs(v.s - playerS) > 13.0) continue;

      const dx = physics.x - v.x;
      const dz = physics.z - v.z;

      const sinV = Math.sin(v.yaw);
      const cosV = Math.cos(v.yaw);
      const localRight = dx * (-cosV) + dz * sinV;
      const localFwd = dx * sinV + dz * cosV;

      const minW = pHalfW + v.dims.halfW;
      const minL = pHalfL + v.dims.halfL;
      const penX = minW - Math.abs(localRight);
      const penZ = minL - Math.abs(localFwd);

      if (penX > 0 && penZ > 0) {
        let sepRight = 0;
        let sepFwd = 0;
        if (penX < penZ) {
          sepRight = (localRight >= 0 ? 1 : -1) * (penX + 0.08);
        } else {
          sepFwd = (localFwd >= 0 ? 1 : -1) * (penZ + 0.08);
        }
        const pushX = sepRight * (-cosV) + sepFwd * sinV;
        const pushZ = sepRight * sinV + sepFwd * cosV;

        const tvx = sinV * v.speed;
        const tvz = cosV * v.speed;
        const relVx = physics.vx - tvx;
        const relVz = physics.vz - tvz;
        const relSpeed = Math.hypot(relVx, relVz);

        const pushLen = Math.hypot(pushX, pushZ) || 1;
        const nx = pushX / pushLen;
        const nz = pushZ / pushLen;
        const vn = relVx * nx + relVz * nz;

        let newVx = physics.vx * 0.72;
        let newVz = physics.vz * 0.72;
        if (vn < 0) {
          newVx -= nx * vn * 0.95;
          newVz -= nz * vn * 0.95;
        }
        newVx += nx * 2.2;
        newVz += nz * 2.2;

        if (v.type !== 'motorcycle' && v.type !== 'scooter') {
          v.speed = Math.max(8, v.speed * 0.85);
        }

        result.hit = true;
        result.strength = Math.max(0.25, Math.min(1.0, relSpeed / 26));
        result.impactPos = {
          x: (physics.x + v.x) * 0.5,
          y: physics.y + 0.75,
          z: (physics.z + v.z) * 0.5,
        };
        result.pushX = pushX;
        result.pushZ = pushZ;
        result.newVx = newVx;
        result.newVz = newVz;
        result.vehicleType = v.type;
        this.nearMissIds.add(v.id);
        return result;
      }

      if (
        !this.nearMissIds.has(v.id)
        && physics.speedKmh > 85
        && Math.abs(localFwd) < minL + 0.4
        && Math.abs(localRight) < minW + 1.25
        && Math.abs(localRight) >= minW
      ) {
        this.nearMissIds.add(v.id);
        result.nearMiss = true;
        result.vehicleType = v.type;
      }
    }

    // Also test left/right cross-traffic at 4-way intersections
    for (const cv of this.crossVehicles) {
      if (Math.abs(cv.ix.s - playerS) > 18.0) continue;
      if (Math.abs(cv.crossLat) > 18.0) continue;

      const dx = physics.x - cv.x;
      const dz = physics.z - cv.z;
      const sinV = Math.sin(cv.yaw);
      const cosV = Math.cos(cv.yaw);
      const localRight = dx * (-cosV) + dz * sinV;
      const localFwd = dx * sinV + dz * cosV;
      const minW = pHalfW + cv.dims.halfW;
      const minL = pHalfL + cv.dims.halfL;
      const penX = minW - Math.abs(localRight);
      const penZ = minL - Math.abs(localFwd);

      if (penX > 0 && penZ > 0) {
        let sepRight = 0;
        let sepFwd = 0;
        if (penX < penZ) sepRight = (localRight >= 0 ? 1 : -1) * (penX + 0.08);
        else sepFwd = (localFwd >= 0 ? 1 : -1) * (penZ + 0.08);
        const pushX = sepRight * (-cosV) + sepFwd * sinV;
        const pushZ = sepRight * sinV + sepFwd * cosV;
        const tvx = sinV * cv.speed;
        const tvz = cosV * cv.speed;
        const relVx = physics.vx - tvx;
        const relVz = physics.vz - tvz;
        const relSpeed = Math.hypot(relVx, relVz);
        const pushLen = Math.hypot(pushX, pushZ) || 1;
        const nx = pushX / pushLen;
        const nz = pushZ / pushLen;
        const vn = relVx * nx + relVz * nz;
        let newVx = physics.vx * 0.72;
        let newVz = physics.vz * 0.72;
        if (vn < 0) {
          newVx -= nx * vn * 0.95;
          newVz -= nz * vn * 0.95;
        }
        newVx += nx * 2.2;
        newVz += nz * 2.2;

        result.hit = true;
        result.strength = Math.max(0.28, Math.min(1.0, relSpeed / 26));
        result.impactPos = {
          x: (physics.x + cv.x) * 0.5,
          y: physics.y + 0.75,
          z: (physics.z + cv.z) * 0.5,
        };
        result.pushX = pushX;
        result.pushZ = pushZ;
        result.newVx = newVx;
        result.newVz = newVz;
        result.vehicleType = cv.type;
        this.nearMissIds.add(cv.id);
        return result;
      }

      if (
        !this.nearMissIds.has(cv.id)
        && physics.speedKmh > 80
        && Math.abs(localFwd) < minL + 1.0
        && Math.abs(localRight) < minW + 1.5
      ) {
        this.nearMissIds.add(cv.id);
        result.nearMiss = true;
        result.vehicleType = cv.type;
      }
    }

    return result;
  }

  getMinimapDots() {
    const out = [];
    for (const v of this.vehicles) {
      out.push({
        x: v.x,
        z: v.z,
        color: v.dir > 0 ? 'rgba(255,255,255,0.5)' : 'rgba(248,113,113,0.45)',
        size: (v.type === 'motorcycle' || v.type === 'scooter') ? 1.6 : 2.1,
      });
    }
    for (const cv of this.crossVehicles) {
      if (Math.abs(cv.crossLat) < 28) {
        out.push({
          x: cv.x,
          z: cv.z,
          color: '#fbbf24',
          size: 2.3,
        });
      }
    }
    return out;
  }
}
