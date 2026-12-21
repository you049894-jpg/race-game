/**
 * TOUGE RUSH - Shared Car Specs & Akina-style Downhill Mountain Pass Track Generator.
 *
 * Coordinate convention (MUST match physics.js and scene.js):
 *   - Right-handed Three.js coordinates (+Y up).
 *   - Car faces +Z when yaw = 0.
 *   - forward = (sin(yaw), 0, cos(yaw))
 *   - left    = (cos(yaw), 0, -sin(yaw))
 *   - right   = (-cos(yaw), 0, sin(yaw))
 *   - Positive steer (A / ArrowLeft) increases yaw (turns LEFT).
 *   - Signed lateral offset d = dot(pos - sample.pos, sample.right): positive = RIGHT of centerline.
 */

import { buildResidentialScene } from './residential_builder.js';
import { buildCircuitScene } from './circuit_builder.js';

export const COURSE_SPECS = {
  akina: {
    id: 'akina',
    name: '秋名ダウンヒル',
    shortTitle: 'AKINA DOWNHILL',
    subtitle: '峠・山道 / 5連ヘアピン / 溝落とし',
    roadWidth: 11.0,
    hasTraffic: false,
    hasCrossTraffic: false,
    hasGutter: true,
    isDaytime: false,
    isFreeRoam: false,
    totalLaps: 1,
    lengthLabel: '2.8 km',
    lanesLabel: '片側1車線',
    accent: '#f59e0b',
  },
  residential: {
    id: 'residential',
    name: '夜の住宅街',
    shortTitle: 'NIGHT RESIDENTIAL',
    subtitle: '夜 / 片側3車線 / 交差点＆一般車',
    roadWidth: 22.0,
    hasTraffic: true,
    hasCrossTraffic: true,
    hasGutter: false,
    isDaytime: false,
    isFreeRoam: false,
    totalLaps: 1,
    lengthLabel: '3.2 km',
    lanesLabel: '片側3車線',
    accent: '#38bdf8',
  },
  day_city: {
    id: 'day_city',
    name: '昼の住宅街',
    shortTitle: 'DAYTIME CITY TURNS',
    subtitle: '昼 / 片側3車線 / 交差点右左折ルート',
    roadWidth: 22.0,
    hasTraffic: true,
    hasCrossTraffic: true,
    hasGutter: false,
    isDaytime: true,
    isFreeRoam: false,
    totalLaps: 1,
    lengthLabel: '3.2 km',
    lanesLabel: '片側3車線',
    accent: '#22c55e',
  },
  free_circuit: {
    id: 'free_circuit',
    name: 'フリーサーキット',
    shortTitle: 'FREE CIRCUIT',
    subtitle: '昼 / 広大な敷地 / コース外も自由走行',
    roadWidth: 18.0,
    hasTraffic: false,
    hasCrossTraffic: false,
    hasGutter: false,
    isDaytime: true,
    isFreeRoam: true,
    isClosedLoop: true,
    totalLaps: 1,
    lengthLabel: 'FREE',
    lanesLabel: '自由走行',
    accent: '#facc15',
  },
  kart_race: {
    id: 'kart_race',
    name: 'サーキット3周',
    shortTitle: 'CIRCUIT 3-LAP',
    subtitle: '昼 / 外壁あり / 3周レース',
    roadWidth: 18.0,
    hasTraffic: false,
    hasCrossTraffic: false,
    hasGutter: false,
    isDaytime: true,
    isFreeRoam: false,
    isClosedLoop: true,
    totalLaps: 3,
    lengthLabel: '3周',
    lanesLabel: 'サーキット',
    accent: '#ef4444',
  },
};

export const COURSE_LIST = [
  COURSE_SPECS.akina,
  COURSE_SPECS.residential,
  COURSE_SPECS.day_city,
  COURSE_SPECS.free_circuit,
  COURSE_SPECS.kart_race,
];

export const CAR_SPECS = {
  trueno86: {
    id: 'trueno86',
    name: 'AE86 TRUENO',
    label: 'SPRINTER TRUENO GT-APEX',
    drivetrain: 'FR',
    color: '#f2f3f5',
    secondaryColor: '#14161b',
    accentColor: '#ff5252',
    mass: 960,
    wheelbase: 2.40,
    cgHeight: 0.48,
    frontWeightBias: 0.52,
    enginePower: 148, // game-tuned kW equivalent
    peakTorque: 215,  // Nm (tuned for exhilarating touge pace)
    redlineRpm: 8500,
    idleRpm: 1050,
    shiftUpRpm: 8050,
    shiftDownRpm: 4500,
    gearRatios: [3.58, 2.02, 1.38, 1.00, 0.86, 0.72],
    finalDrive: 4.55,
    wheelRadius: 0.30,
    frontGrip: 1.18,
    rearGrip: 1.07,
    driftStability: 1.24,
    dragCoeff: 0.34,
    brakeForce: 14200,
    maxSteerAngle: 0.58,
    engineBaseHz: 62,
    engineHarmonic: 2.0,
    stats: { grip: 72, drift: 95, accel: 80, speed: 78 },
    description: '超軽量FRハッチバック。自在なドリフトと下りヘアピンでの鋭い回頭性。',
  },
  fd3s: {
    id: 'fd3s',
    name: 'RX-7 FD3S',
    label: 'EFINI RX-7 TYPE-R',
    drivetrain: 'FR',
    color: '#f5c400',
    secondaryColor: '#1b1d22',
    accentColor: '#ff8a00',
    mass: 1220,
    wheelbase: 2.43,
    cgHeight: 0.44,
    frontWeightBias: 0.50,
    enginePower: 210,
    peakTorque: 295,
    redlineRpm: 8200,
    idleRpm: 1000,
    shiftUpRpm: 7850,
    shiftDownRpm: 4400,
    gearRatios: [3.48, 2.02, 1.39, 1.00, 0.81, 0.68],
    finalDrive: 4.10,
    wheelRadius: 0.315,
    frontGrip: 1.26,
    rearGrip: 1.14,
    driftStability: 1.12,
    dragCoeff: 0.29,
    brakeForce: 16800,
    maxSteerAngle: 0.55,
    engineBaseHz: 78,
    engineHarmonic: 1.5,
    stats: { grip: 86, drift: 88, accel: 90, speed: 92 },
    description: '理想的な50:50重量配分とロータリーターボ。中高速コーナーで圧倒的。',
  },
  r32gtr: {
    id: 'r32gtr',
    name: 'GT-R R32',
    label: 'SKYLINE GT-R V-SPEC',
    drivetrain: 'AWD',
    color: '#6b7280',
    secondaryColor: '#191c22',
    accentColor: '#ff3b3b',
    mass: 1380,
    wheelbase: 2.61,
    cgHeight: 0.50,
    frontWeightBias: 0.56,
    enginePower: 235,
    peakTorque: 345,
    redlineRpm: 8000,
    idleRpm: 950,
    shiftUpRpm: 7650,
    shiftDownRpm: 4200,
    gearRatios: [3.21, 1.93, 1.30, 1.00, 0.75, 0.64],
    finalDrive: 4.11,
    wheelRadius: 0.325,
    frontGrip: 1.22,
    rearGrip: 1.24,
    driftStability: 1.35,
    dragCoeff: 0.33,
    brakeForce: 18500,
    maxSteerAngle: 0.52,
    engineBaseHz: 54,
    engineHarmonic: 3.0,
    stats: { grip: 95, drift: 70, accel: 94, speed: 96 },
    description: 'ATTESA E-TS四輪駆動。ヘアピン立ち上がりの加速トラクションは最強クラス。',
  },
};

export const CAR_LIST = [CAR_SPECS.trueno86, CAR_SPECS.fd3s, CAR_SPECS.r32gtr];

// Deterministic PRNG for consistent tree & city-light placement across all clients.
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

/**
 * Hand-crafted Akina-style downhill mountain pass control points.
 * Strictly progresses in -Z so segments never overlap horizontally, while
 * featuring sweeping summit S-bends, technical mid-section, and 5 iconic
 * wide alternating hairpins (5連ヘアピン) descending ~160m into the valley.
 *
 * Total arc length: ~2.6 km.
 */
export const TRACK_CONTROL_POINTS = [
  // Level summit start straight (flat so starting grid cars rest evenly)
  [0, 162, 0],
  [0, 162, -45],
  [0, 162, -95],
  [4, 160, -145],

  // Flowing high-speed S-bends
  [36, 155, -198],
  [78, 148, -252],
  [82, 141, -315],
  [42, 134, -372],
  [-22, 126, -424],
  [-68, 118, -478],
  [-58, 111, -540],
  [-4, 104, -595],

  // Technical mid-touge curves leading into the 5 hairpins
  [54, 97, -648],
  [86, 91, -708],
  [60, 84, -764],
  [6, 78, -812],
  [-48, 72, -858],

  // Hairpin 1 (Far Left -> sweeps RIGHT)
  [-98, 66, -898],
  [-116, 61, -942],
  [-86, 56, -982],
  [-12, 51, -1012],

  // Hairpin 2 (Far Right -> sweeps LEFT)
  [72, 46, -1042],
  [108, 41, -1086],
  [84, 37, -1128],
  [12, 33, -1158],

  // Hairpin 3 (Far Left -> sweeps RIGHT)
  [-72, 29, -1188],
  [-108, 25, -1232],
  [-82, 21, -1274],
  [-10, 18, -1304],

  // Hairpin 4 (Far Right -> sweeps LEFT)
  [74, 15, -1334],
  [110, 12, -1378],
  [82, 9, -1420],
  [10, 7, -1450],

  // Hairpin 5 (Far Left -> sweeps RIGHT into fast finish valley)
  [-70, 5, -1480],
  [-102, 3.5, -1524],
  [-72, 2, -1566],
  [-12, 1, -1606],

  // Fast sweeping descent & straight finish gantry
  [28, 0.2, -1668],
  [24, 0, -1738],
  [0, 0, -1815],
  [0, 0, -1895],
  [0, 0, -1965],
];

/**
 * Night Residential 6-Lane Avenue (3 outbound + 3 oncoming, Japanese left-hand traffic).
 * Strictly decreases in -Z with wide sweeping curves (min turn radius >= 55m) so the
 * 22m wide road, sidewalks, utility poles, and houses/apartments never overlap.
 * Total length: ~3.2 km.
 */
export const RESIDENTIAL_CONTROL_POINTS = [
  [0, 0, 0],
  [0, 0, -100],
  [0, 0, -210],
  [0, 0, -330],
  [8, 0.5, -455],
  [36, 1.5, -575],
  [76, 2.5, -695],
  [104, 3.0, -820],
  [98, 2.5, -945],
  [60, 1.5, -1065],
  [4, 0.8, -1180],
  [-56, 0.5, -1295],
  [-96, 1.2, -1415],
  [-102, 2.4, -1540],
  [-72, 3.8, -1665],
  [-18, 4.6, -1785],
  [44, 4.0, -1905],
  [88, 2.6, -2025],
  [96, 1.4, -2150],
  [66, 0.6, -2275],
  [20, 0.2, -2395],
  [-16, 0, -2515],
  [-22, 0, -2640],
  [-4, 0, -2765],
  [0, 0, -2890],
  [0, 0, -3015],
  [0, 0, -3140],
];

/**
 * Daytime Residential City Network (~3.2 km, 6-lane: 3+3).
 * Features curved boulevards AND 4 crisp 90-degree intersection turns (右折/左折)
 * with quarter-circle geometry so inner curbs never fold and legs never intersect.
 */
export const DAY_CITY_CONTROL_POINTS = [
  // Leg 1 (-Z)
  [0, 0, 0],
  [0, 0, -95],
  [0, 0, -195],
  [0, 0, -295],
  [0, 0, -395],
  [0, 0, -490],
  [0, 0, -545],
  // Turn 1 (90° RIGHT -> +X, R~32m)
  [14, 0, -582],
  [50, 0, -596],
  [105, 0, -596],
  // Leg 2 (+X gentle urban curve)
  [205, 0.5, -600],
  [315, 1.2, -616],
  [430, 1.0, -634],
  [545, 0.5, -640],
  [645, 0, -640],
  [700, 0, -640],
  // Turn 2 (90° LEFT -> -Z, R~32m)
  [737, 0, -654],
  [751, 0, -690],
  [751, 0, -745],
  // Leg 3 (-Z slight curve)
  [749, 0.5, -845],
  [739, 1.2, -955],
  [735, 0.8, -1065],
  [735, 0, -1165],
  [735, 0, -1220],
  // Turn 3 (90° LEFT -> -X, R~32m)
  [721, 0, -1257],
  [685, 0, -1271],
  [630, 0, -1271],
  // Leg 4 (-X gentle curve)
  [525, 0.5, -1275],
  [410, 1.2, -1294],
  [295, 0.8, -1310],
  [185, 0.2, -1312],
  [115, 0, -1312],
  // Turn 4 (90° RIGHT -> -Z, R~32m)
  [78, 0, -1326],
  [64, 0, -1362],
  [64, 0, -1418],
  // Leg 5 (-Z final sprint to finish)
  [64, 0, -1520],
  [64, 0, -1630],
  [64, 0, -1740],
  [64, 0, -1850],
  [64, 0, -1960],
];

/**
 * Vast Free-Roam Kart Circuit Layout (closed loop, y = 0).
 * Modeled closely after the uploaded kart circuit diagram:
 *   - Home straight at bottom (Z = +158) going LEFT (-X) through the yellow start gantry
 *   - Big left-end sweeper (X ~ -340) heading NORTH (-Z)
 *   - Top-left flowing S-bends (dip down, rise up)
 *   - Infield hairpin swinging back LEFT then diving into middle straight
 *   - Right-side technical "A" corner S-curves
 *   - Right-end wide U-turn (X ~ +340) returning onto the home straight!
 */
export const FREE_CIRCUIT_CONTROL_POINTS = [
  // Home straight (heading LEFT along -X)
  [160, 0, 158],
  [40, 0, 158],
  [-80, 0, 158],
  [-210, 0, 158],
  // Turn 1 (Left sweeper -> NORTH)
  [-305, 0, 146],
  [-350, 0, 92],
  [-352, 0, -10],
  [-340, 0, -105],
  // Top-left S-curves
  [-282, 0, -138],
  [-212, 0, -116],
  [-155, 0, -134],
  [-95, 0, -142],
  [-56, 0, -108],
  // Infield hairpin heading back LEFT then swinging down
  [-110, 0, -68],
  [-205, 0, -48],
  [-275, 0, -28],
  [-286, 0, 22],
  [-235, 0, 56],
  // Long middle straight heading RIGHT (+X) toward the "A" corner
  [-120, 0, 48],
  [-10, 0, 26],
  [55, 0, -15],
  // Technical "A" corner S-bend (middle-right)
  [85, 0, -82],
  [145, 0, -108],
  [190, 0, -70],
  [230, 0, -96],
  [298, 0, -108],
  // Right-end big sweeping U-turn back to home straight
  [352, 0, -65],
  [355, 0, 32],
  [322, 0, 118],
  [255, 0, 154],
];

// Standalone Catmull-Rom interpolation so TougeTrack works cleanly even without Three.js (for verification scripts).
function catmullRomVec3(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    z: 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  };
}

function sampleRawSpline(points, subdivisionsPerSeg = 40, closed = false) {
  const n = points.length;
  const raw = [];
  if (closed) {
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n];
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const p3 = points[(i + 2) % n];
      for (let j = 0; j < subdivisionsPerSeg; j++) {
        const t = j / subdivisionsPerSeg;
        raw.push(catmullRomVec3(p0, p1, p2, p3, t));
      }
    }
    // Close exact loop seam
    raw.push({ ...raw[0] });
    return raw;
  }
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    const steps = i === n - 2 ? subdivisionsPerSeg + 1 : subdivisionsPerSeg;
    for (let j = 0; j < steps; j++) {
      const t = j / subdivisionsPerSeg;
      raw.push(catmullRomVec3(p0, p1, p2, p3, t));
    }
  }
  return raw;
}

function normalize3(v) {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross3(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export class TougeTrack {
  constructor(courseId = 'akina') {
    this.courseId = COURSE_SPECS[courseId] ? courseId : 'akina';
    this.courseSpec = COURSE_SPECS[this.courseId];
    this.roadWidth = this.courseSpec.roadWidth;
    this.halfWidth = this.roadWidth * 0.5;
    this.hasTraffic = this.courseSpec.hasTraffic;
    this.hasCrossTraffic = Boolean(this.courseSpec.hasCrossTraffic);
    this.hasGutter = this.courseSpec.hasGutter;
    this.isDaytime = Boolean(this.courseSpec.isDaytime);
    this.isFreeRoam = Boolean(this.courseSpec.isFreeRoam);
    this.isClosedLoop = Boolean(this.courseSpec.isClosedLoop);
    this.totalLaps = this.courseSpec.totalLaps || 1;
    this.freeRoamBounds = this.isFreeRoam
      ? { minX: -505, maxX: 505, minZ: -325, maxZ: 325 }
      : null;
    this.gutterInner = 3.7;
    this.gutterOuter = 5.15;
    this.sectorRatios = [0.33, 0.66];
    this.finishS = 0;
    this.startS = this.isClosedLoop ? 210 : 54;
    this.samples = [];
    this.intersections = [];
    this.turnCorners = [];
    this.totalLength = 0;
    this._buildSamples();
  }

  _buildSamples() {
    const srcPoints = (this.courseId === 'free_circuit' || this.courseId === 'kart_race')
      ? FREE_CIRCUIT_CONTROL_POINTS
      : this.courseId === 'day_city'
        ? DAY_CITY_CONTROL_POINTS
        : this.courseId === 'residential'
          ? RESIDENTIAL_CONTROL_POINTS
          : TRACK_CONTROL_POINTS;
    const ctrl = srcPoints.map(([x, y, z]) => ({ x, y, z }));
    const raw = sampleRawSpline(ctrl, 42, this.isClosedLoop);

    // Build cumulative arc length table.
    const cumLen = [0];
    let total = 0;
    for (let i = 1; i < raw.length; i++) {
      const dx = raw[i].x - raw[i - 1].x;
      const dy = raw[i].y - raw[i - 1].y;
      const dz = raw[i].z - raw[i - 1].z;
      total += Math.hypot(dx, dy, dz);
      cumLen.push(total);
    }

    const targetSpacing = 2.0;
    const count = Math.floor(total / targetSpacing) + 1;
    const worldUp = { x: 0, y: 1, z: 0 };

    const uniform = [];
    let rawIdx = 0;
    for (let i = 0; i < count; i++) {
      const s = Math.min(i * targetSpacing, total);
      while (rawIdx < cumLen.length - 2 && cumLen[rawIdx + 1] < s) {
        rawIdx++;
      }
      const l0 = cumLen[rawIdx];
      const l1 = cumLen[rawIdx + 1];
      const alpha = l1 > l0 ? (s - l0) / (l1 - l0) : 0;
      const a = raw[rawIdx];
      const b = raw[rawIdx + 1];
      uniform.push({
        s,
        pos: {
          x: a.x + (b.x - a.x) * alpha,
          y: a.y + (b.y - a.y) * alpha,
          z: a.z + (b.z - a.z) * alpha,
        },
      });
    }

    this.totalLength = total;
    this.finishS = Math.max(this.startS + 100, this.totalLength - 85);

    const n = uniform.length;
    const ringN = this.isClosedLoop && n > 1 ? n - 1 : n;
    const yaws = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      const prev = this.isClosedLoop
        ? uniform[(i - 1 + ringN) % ringN].pos
        : uniform[Math.max(0, i - 1)].pos;
      const next = this.isClosedLoop
        ? uniform[(i + 1) % ringN].pos
        : uniform[Math.min(n - 1, i + 1)].pos;
      const tangent = normalize3({
        x: next.x - prev.x,
        y: next.y - prev.y,
        z: next.z - prev.z,
      });

      // Right-hand side of travel direction: right = tangent x worldUp
      const flatTan = normalize3({ x: tangent.x, y: 0, z: tangent.z });
      const right = normalize3(cross3(flatTan, worldUp));
      const up = normalize3(cross3(right, tangent));
      const yaw = Math.atan2(flatTan.x, flatTan.z);
      yaws[i] = yaw;

      this.samples.push({
        index: i,
        s: uniform[i].s,
        pos: uniform[i].pos,
        tangent,
        flatTangent: flatTan,
        right,
        up,
        yaw,
        curvature: 0,
        bank: 0,
        gutterSide: 0,
      });
    }

    // Compute signed horizontal curvature (positive = turning LEFT, negative = turning RIGHT).
    // With yaw = atan2(tx, tz), increasing yaw turns LEFT.
    const span = 5;
    for (let i = 0; i < n; i++) {
      const i0 = this.isClosedLoop
        ? (i - span + ringN) % ringN
        : Math.max(0, i - span);
      const i1 = this.isClosedLoop
        ? (i + span) % ringN
        : Math.min(n - 1, i + span);
      let dyaw = yaws[i1] - yaws[i0];
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const ds = this.isClosedLoop
        ? span * 2 * targetSpacing
        : Math.max(0.5, this.samples[i1].s - this.samples[i0].s);
      const curv = dyaw / ds; // rad/m (+ left, - right)
      this.samples[i].curvature = curv;
      this.samples[i].bank = Math.max(-0.08, Math.min(0.08, curv * 1.4));
    }

    // Smooth curvature & determine inside drainage gutter ("溝") side.
    const smoothed = new Float64Array(n);
    const kWin = 4;
    for (let i = 0; i < n; i++) {
      let sum = 0;
      let cnt = 0;
      if (this.isClosedLoop) {
        for (let offset = -kWin; offset <= kWin; offset++) {
          const j = (i + offset + ringN) % ringN;
          sum += this.samples[j].curvature;
          cnt++;
        }
      } else {
        for (let j = Math.max(0, i - kWin); j <= Math.min(n - 1, i + kWin); j++) {
          sum += this.samples[j].curvature;
          cnt++;
        }
      }
      smoothed[i] = sum / cnt;
    }

    for (let i = 0; i < n; i++) {
      const c = smoothed[i];
      this.samples[i].curvature = c;
      if (!this.hasGutter) {
        this.samples[i].gutterSide = 0;
      } else if (c > 0.011) {
        // Turning LEFT (c > 0): inside is LEFT (gutterSide = -1).
        this.samples[i].gutterSide = -1;
      } else if (c < -0.011) {
        // Turning RIGHT (c < 0): inside is RIGHT (gutterSide = +1).
        this.samples[i].gutterSide = 1;
      } else {
        this.samples[i].gutterSide = 0;
      }
    }

    // Detect 4-way cross-street intersections & sharp 90° turn intersections for urban routes
    this.intersections = [];
    this.turnCorners = [];
    if (this.hasTraffic) {
      let lastCornerS = -200;
      for (let i = 20; i < n - 20; i++) {
        const sp = this.samples[i];
        const absC = Math.abs(sp.curvature);
        if (absC > 0.015 && sp.s - lastCornerS > 120) {
          // Find peak curvature sample in nearby window
          let peak = sp;
          for (let j = i; j < Math.min(n - 10, i + 28); j++) {
            if (Math.abs(this.samples[j].curvature) > Math.abs(peak.curvature)) {
              peak = this.samples[j];
            }
          }
          this.turnCorners.push({
            s: peak.s,
            pos: peak.pos,
            right: peak.right,
            flatTangent: peak.flatTangent,
            yaw: peak.yaw,
            turnDir: peak.curvature > 0 ? 'left' : 'right',
          });
          lastCornerS = peak.s;
          i = Math.max(i, peak.index + 24);
        }
      }

      // Place straight 4-way cross-street intersections spaced cleanly (>= 240m apart)
      let lastIxS = this.startS + 40;
      for (let i = 0; i < n; i++) {
        const sp = this.samples[i];
        if (sp.s < this.startS + 160 || sp.s > this.finishS - 160) continue;
        if (sp.s - lastIxS < 240) continue;
        if (Math.abs(sp.curvature) >= 0.005) continue;
        const farFromCorner = this.turnCorners.every((c) => Math.abs(c.s - sp.s) > 95);
        if (!farFromCorner) continue;
        this.intersections.push({
          id: this.intersections.length,
          s: sp.s,
          pos: sp.pos,
          right: sp.right,
          flatTangent: sp.flatTangent,
          yaw: sp.yaw,
        });
        lastIxS = sp.s;
      }
    }
  }

  sampleAtS(s) {
    const clamped = Math.max(0, Math.min(this.totalLength, s));
    const idxF = (clamped / this.totalLength) * (this.samples.length - 1);
    const i0 = Math.max(0, Math.min(this.samples.length - 2, Math.floor(idxF)));
    const i1 = i0 + 1;
    const s0 = this.samples[i0];
    const s1 = this.samples[i1];
    const t = s1.s > s0.s ? Math.max(0, Math.min(1, (clamped - s0.s) / (s1.s - s0.s))) : 0;

    let dyaw = s1.yaw - s0.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;

    const tangent = normalize3({
      x: s0.tangent.x + (s1.tangent.x - s0.tangent.x) * t,
      y: s0.tangent.y + (s1.tangent.y - s0.tangent.y) * t,
      z: s0.tangent.z + (s1.tangent.z - s0.tangent.z) * t,
    });
    const flatTangent = normalize3({ x: tangent.x, y: 0, z: tangent.z });

    return {
      index: t < 0.5 ? i0 : i1,
      s: clamped,
      progress: Math.max(0, Math.min(1, (clamped - this.startS) / (this.finishS - this.startS))),
      pos: {
        x: s0.pos.x + (s1.pos.x - s0.pos.x) * t,
        y: s0.pos.y + (s1.pos.y - s0.pos.y) * t,
        z: s0.pos.z + (s1.pos.z - s0.pos.z) * t,
      },
      tangent,
      flatTangent,
      right: normalize3({
        x: s0.right.x + (s1.right.x - s0.right.x) * t,
        y: s0.right.y + (s1.right.y - s0.right.y) * t,
        z: s0.right.z + (s1.right.z - s0.right.z) * t,
      }),
      up: normalize3({
        x: s0.up.x + (s1.up.x - s0.up.x) * t,
        y: s0.up.y + (s1.up.y - s0.up.y) * t,
        z: s0.up.z + (s1.up.z - s0.up.z) * t,
      }),
      yaw: s0.yaw + dyaw * t,
      curvature: s0.curvature + (s1.curvature - s0.curvature) * t,
      gutterSide: t < 0.5 ? s0.gutterSide : s1.gutterSide,
    };
  }

  query(worldPos, hintIndex = -1) {
    const n = this.samples.length;
    const ringN = this.isClosedLoop && n > 1 ? n - 1 : n;
    const px = worldPos.x;
    const pz = worldPos.z;
    let bestIdx = 0;
    let bestDistSq = Infinity;

    const searchRange = (start, end, step = 1) => {
      if (this.isClosedLoop) {
        for (let i = start; i <= end; i += step) {
          const idx = ((i % ringN) + ringN) % ringN;
          const sp = this.samples[idx].pos;
          const dx = px - sp.x;
          const dz = pz - sp.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
        return;
      }
      const s = Math.max(0, start);
      const e = Math.min(n - 1, end);
      for (let i = s; i <= e; i += step) {
        const sp = this.samples[i].pos;
        const dx = px - sp.x;
        const dz = pz - sp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    };

    if (hintIndex >= 0 && hintIndex < n) {
      searchRange(hintIndex - 32, hintIndex + 32, 1);
    }

    // Fallback global scan if no hint or car jumped far away.
    if (bestDistSq > 900 || hintIndex < 0) {
      bestDistSq = Infinity;
      searchRange(0, ringN - 1, 8);
      searchRange(bestIdx - 10, bestIdx + 10, 1);
    }

    // Refine projection on best adjacent segment [i0, i1].
    const candidates = this.isClosedLoop
      ? [((bestIdx - 1 + ringN) % ringN), (bestIdx % ringN)]
      : [Math.max(0, bestIdx - 1), Math.min(n - 2, bestIdx)];
    let segIdx = candidates[1];
    let segT = 0;
    let bestProjDistSq = Infinity;

    for (const candidate of candidates) {
      const a = this.samples[candidate].pos;
      const b = this.samples[candidate + 1].pos;
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const abLenSq = abx * abx + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (pz - a.z) * abz) / abLenSq));
      const cx = a.x + abx * t;
      const cz = a.z + abz * t;
      const dSq = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
      if (dSq < bestProjDistSq) {
        bestProjDistSq = dSq;
        segIdx = candidate;
        segT = t;
      }
    }

    const s0 = this.samples[segIdx];
    const s1 = this.samples[segIdx + 1];
    const pos = {
      x: s0.pos.x + (s1.pos.x - s0.pos.x) * segT,
      y: s0.pos.y + (s1.pos.y - s0.pos.y) * segT,
      z: s0.pos.z + (s1.pos.z - s0.pos.z) * segT,
    };
    const tangent = normalize3({
      x: s0.tangent.x + (s1.tangent.x - s0.tangent.x) * segT,
      y: s0.tangent.y + (s1.tangent.y - s0.tangent.y) * segT,
      z: s0.tangent.z + (s1.tangent.z - s0.tangent.z) * segT,
    });
    const flatTangent = normalize3({ x: tangent.x, y: 0, z: tangent.z });
    const right = normalize3({
      x: s0.right.x + (s1.right.x - s0.right.x) * segT,
      y: s0.right.y + (s1.right.y - s0.right.y) * segT,
      z: s0.right.z + (s1.right.z - s0.right.z) * segT,
    });
    const up = normalize3({
      x: s0.up.x + (s1.up.x - s0.up.x) * segT,
      y: s0.up.y + (s1.up.y - s0.up.y) * segT,
      z: s0.up.z + (s1.up.z - s0.up.z) * segT,
    });
    const s = s0.s + (s1.s - s0.s) * segT;
    const lateral = (px - pos.x) * right.x + (pz - pos.z) * right.z;
    const curvature = s0.curvature + (s1.curvature - s0.curvature) * segT;

    let dyaw = s1.yaw - s0.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const yaw = s0.yaw + dyaw * segT;

    const gutterSide = segT < 0.5 ? s0.gutterSide : s1.gutterSide;
    const progress = Math.max(0, Math.min(1, (s - this.startS) / (this.finishS - this.startS)));

    return {
      index: this.isClosedLoop
        ? ((segT < 0.5 ? segIdx : segIdx + 1) % ringN)
        : (segT < 0.5 ? segIdx : segIdx + 1),
      s,
      progress,
      pos,
      tangent,
      flatTangent,
      right,
      up,
      height: pos.y,
      lateral,
      curvature,
      gutterSide,
      yaw,
    };
  }

  getGridTransform(slotIndex = 0) {
    if (this.isClosedLoop) {
      const row = Math.floor(slotIndex / 2);
      const col = slotIndex % 2;
      const s = Math.max(12, this.startS - 7 - row * 8.5);
      const lateral = col === 0 ? -3.4 : 3.4;
      const sp = this.sampleAtS(s);
      return {
        x: sp.pos.x + sp.right.x * lateral,
        y: sp.pos.y,
        z: sp.pos.z + sp.right.z * lateral,
        yaw: sp.yaw,
        s,
        lateral,
        sampleIndex: sp.index,
      };
    }

    if (this.hasTraffic) {
      // 3-across starting grid inside the left 3 outbound lanes
      const lanes = [-8.7, -5.5, -2.3];
      const row = Math.floor(slotIndex / 3);
      const col = slotIndex % 3;
      const s = Math.max(12, this.startS - 6 - row * 9.0);
      const lateral = lanes[col];
      const sp = this.sampleAtS(s);
      return {
        x: sp.pos.x + sp.right.x * lateral,
        y: sp.pos.y,
        z: sp.pos.z + sp.right.z * lateral,
        yaw: sp.yaw,
        s,
        lateral,
        sampleIndex: sp.index,
      };
    }

    const row = Math.floor(slotIndex / 2);
    const col = slotIndex % 2;
    const s = Math.max(12, this.startS - 6 - row * 8.5);
    const lateral = col === 0 ? -2.3 : 2.3;
    const sp = this.sampleAtS(s);
    return {
      x: sp.pos.x + sp.right.x * lateral,
      y: sp.pos.y,
      z: sp.pos.z + sp.right.z * lateral,
      yaw: sp.yaw,
      s,
      lateral,
      sampleIndex: sp.index,
    };
  }

  getMinimapPoints(step = 5) {
    const pts = [];
    for (let i = 0; i < this.samples.length; i += step) {
      const p = this.samples[i].pos;
      pts.push({ x: p.x, z: p.z, s: this.samples[i].s });
    }
    const last = this.samples[this.samples.length - 1];
    pts.push({ x: last.pos.x, z: last.pos.z, s: last.s });
    return pts;
  }

  _createAsphaltTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const rand = mulberry32(8600);

    // Base dark mountain asphalt.
    ctx.fillStyle = '#323744';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle aggregate grain.
    for (let i = 0; i < 6500; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const v = 40 + Math.floor(rand() * 32);
      ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle worn dark tire tracks in both lanes.
    const drawLaneWear = (cx) => {
      const grad = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.25, 'rgba(8,9,12,0.34)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.06)');
      grad.addColorStop(0.75, 'rgba(8,9,12,0.34)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - 48, 0, 96, 512);
    };
    drawLaneWear(140);
    drawLaneWear(372);

    // Crisp outer shoulder white lines.
    ctx.fillStyle = 'rgba(225,230,238,0.88)';
    ctx.fillRect(14, 0, 10, 512);
    ctx.fillRect(488, 0, 10, 512);

    // Iconic Japanese mountain road dashed amber-yellow center line.
    ctx.fillStyle = 'rgba(245,180,38,0.92)';
    ctx.fillRect(251, 32, 10, 200);
    ctx.fillRect(251, 288, 10, 200);

    // Subtle dark shoulders outside the white lines.
    ctx.fillStyle = 'rgba(14,16,20,0.55)';
    ctx.fillRect(0, 0, 14, 512);
    ctx.fillRect(498, 0, 14, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createChevronTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(22, 10);
    ctx.lineTo(68, 10);
    ctx.lineTo(114, 64);
    ctx.lineTo(68, 118);
    ctx.lineTo(22, 118);
    ctx.lineTo(68, 64);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#111216';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 122);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createBannerTexture(THREE, title, accent, checkered = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0f131d';
    ctx.fillRect(0, 0, 512, 128);

    if (checkered) {
      const sz = 24;
      for (let x = 0; x < 512; x += sz) {
        for (let r = 0; r < 2; r++) {
          ctx.fillStyle = ((x / sz + r) % 2 === 0) ? '#f4f4f6' : '#111318';
          ctx.fillRect(x, r * 20, sz, 20);
          ctx.fillRect(x, 128 - (r + 1) * 20, sz, 20);
        }
      }
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, 512, 16);
      ctx.fillRect(0, 112, 512, 16);
    }

    ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent;
    ctx.fillText(title, 256, 66);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createGlowTexture(THREE, colorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, colorHex);
    grad.addColorStop(0.35, colorHex + '88');
    grad.addColorStop(1, colorHex + '00');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  _buildRibbonGeometry(THREE, leftOffsets, rightOffsets, uvs, colors = null, step = 1) {
    const positions = [];
    const uvArr = [];
    const colorArr = [];
    const indices = [];

    const samples = this.samples;
    const maxIdx = samples.length - 1;
    const used = [];
    for (let i = 0; i < maxIdx; i += step) used.push(i);
    used.push(maxIdx);

    for (let k = 0; k < used.length; k++) {
      const i = used[k];
      const sp = samples[i];
      const l = leftOffsets(sp, i);
      const r = rightOffsets(sp, i);

      positions.push(
        sp.pos.x + sp.right.x * l.lat, sp.pos.y + l.dy, sp.pos.z + sp.right.z * l.lat,
        sp.pos.x + sp.right.x * r.lat, sp.pos.y + r.dy, sp.pos.z + sp.right.z * r.lat,
      );

      const v = uvs(sp, i);
      uvArr.push(0, v, 1, v);

      if (colors) {
        const [cl, cr] = colors(sp, i);
        colorArr.push(cl[0], cl[1], cl[2], cr[0], cr[1], cr[2]);
      }

      if (k > 0) {
        const a = (k - 1) * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    if (colors) {
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colorArr, 3));
    }
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  buildSceneObjects(THREE) {
    if (this.courseId === 'free_circuit' || this.courseId === 'kart_race') {
      return buildCircuitScene(THREE, this);
    }
    if (this.courseId === 'residential' || this.courseId === 'day_city') {
      return buildResidentialScene(THREE, this);
    }
    const group = new THREE.Group();
    const rand = mulberry32(19980418);
    const hw = this.halfWidth;

    // 1. Main asphalt road surface (1 draw call)
    const asphaltTex = this._createAsphaltTexture(THREE);
    const roadGeo = this._buildRibbonGeometry(
      THREE,
      () => ({ lat: -hw, dy: 0 }),
      () => ({ lat: hw, dy: 0 }),
      (sp) => sp.s / 14.0,
      null,
      1,
    );
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.86,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    group.add(roadMesh);

    // 2. Inside concrete drainage gutter ("溝") strips at sharp corners (1 merged draw call)
    {
      const positions = [];
      const indices = [];
      let vCount = 0;
      for (let i = 0; i < this.samples.length - 1; i++) {
        const s0 = this.samples[i];
        const s1 = this.samples[i + 1];
        if (s0.gutterSide === 0 || s0.gutterSide !== s1.gutterSide) continue;
        const side = s0.gutterSide;
        const latInner = side * 4.55;
        const latOuter = side * (hw - 0.04);

        const pushQuadVert = (sp, lat, dy) => {
          positions.push(
            sp.pos.x + sp.right.x * lat,
            sp.pos.y + dy,
            sp.pos.z + sp.right.z * lat,
          );
        };
        pushQuadVert(s0, latInner, 0.03);
        pushQuadVert(s0, latOuter, -0.05);
        pushQuadVert(s1, latInner, 0.03);
        pushQuadVert(s1, latOuter, -0.05);

        indices.push(vCount, vCount + 1, vCount + 2, vCount + 1, vCount + 3, vCount + 2);
        vCount += 4;
      }
      if (positions.length > 0) {
        const gutterGeo = new THREE.BufferGeometry();
        gutterGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        gutterGeo.setIndex(indices);
        gutterGeo.computeVertexNormals();
        const gutterMat = new THREE.MeshStandardMaterial({
          color: 0x5c616c,
          roughness: 0.95,
          metalness: 0.05,
          side: THREE.DoubleSide,
        });
        group.add(new THREE.Mesh(gutterGeo, gutterMat));
      }
    }

    // 3. Smooth continuous mountain shoulder/terrain skirts on both sides (zero sign-flip walls)
    const leftCliffGeo = this._buildRibbonGeometry(
      THREE,
      (sp) => ({ lat: -(hw + 22), dy: 15 + Math.sin(sp.s * 0.015) * 4 }),
      () => ({ lat: -(hw - 0.1), dy: -0.06 }),
      (sp) => sp.s / 20.0,
      () => [[0.16, 0.20, 0.19], [0.24, 0.26, 0.29]],
      2,
    );
    const rightSlopeGeo = this._buildRibbonGeometry(
      THREE,
      () => ({ lat: hw - 0.1, dy: -0.06 }),
      (sp) => ({ lat: hw + 22, dy: -14 - Math.sin(sp.s * 0.012) * 3 }),
      (sp) => sp.s / 20.0,
      () => [[0.24, 0.26, 0.29], [0.10, 0.14, 0.14]],
      2,
    );
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.0,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(leftCliffGeo, terrainMat));
    group.add(new THREE.Mesh(rightSlopeGeo, terrainMat));

    // Distant dark outer ground skirt so the horizon feels deep.
    const valleyLeftGeo = this._buildRibbonGeometry(
      THREE,
      () => ({ lat: -(hw + 125), dy: -45 }),
      (sp) => ({ lat: -(hw + 21), dy: 15 + Math.sin(sp.s * 0.015) * 4 }),
      (sp) => sp.s / 40.0,
      () => [[0.06, 0.08, 0.11], [0.14, 0.18, 0.17]],
      4,
    );
    const valleyRightGeo = this._buildRibbonGeometry(
      THREE,
      (sp) => ({ lat: hw + 21, dy: -14 - Math.sin(sp.s * 0.012) * 3 }),
      () => ({ lat: hw + 125, dy: -68 }),
      (sp) => sp.s / 40.0,
      () => [[0.10, 0.14, 0.14], [0.05, 0.07, 0.10]],
      4,
    );
    group.add(new THREE.Mesh(valleyLeftGeo, terrainMat));
    group.add(new THREE.Mesh(valleyRightGeo, terrainMat));

    // 4. Steel W-beam Guardrails along both sides (2 thin ribbon meshes + 1 InstancedMesh of posts)
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xc2c8d2,
      roughness: 0.45,
      metalness: 0.65,
      side: THREE.DoubleSide,
    });
    const buildRail = (sideSign) => this._buildRibbonGeometry(
      THREE,
      () => ({ lat: sideSign * (hw + 0.16), dy: 0.42 }),
      () => ({ lat: sideSign * (hw + 0.16), dy: 0.80 }),
      (sp) => sp.s / 8.0,
      null,
      2,
    );
    group.add(new THREE.Mesh(buildRail(-1), railMat));
    group.add(new THREE.Mesh(buildRail(1), railMat));

    // Guardrail posts & reflective delineators (InstancedMesh).
    const postPositions = [];
    const reflectorPositions = [];
    for (let i = 0; i < this.samples.length; i += 4) {
      const sp = this.samples[i];
      for (const side of [-1, 1]) {
        postPositions.push({
          x: sp.pos.x + sp.right.x * side * (hw + 0.25),
          y: sp.pos.y + 0.42,
          z: sp.pos.z + sp.right.z * side * (hw + 0.25),
          yaw: sp.yaw,
        });
        if (i % 8 === 0) {
          reflectorPositions.push({
            x: sp.pos.x + sp.right.x * side * (hw + 0.10),
            y: sp.pos.y + 0.84,
            z: sp.pos.z + sp.right.z * side * (hw + 0.10),
            side,
          });
        }
      }
    }
    const dummy = new THREE.Object3D();
    const postGeo = new THREE.BoxGeometry(0.11, 0.90, 0.11);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x7b8391, roughness: 0.6, metalness: 0.5 });
    const postInst = new THREE.InstancedMesh(postGeo, postMat, postPositions.length);
    postPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);
    });
    group.add(postInst);

    const refGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const refMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const refInst = new THREE.InstancedMesh(refGeo, refMat, reflectorPositions.length);
    reflectorPositions.forEach((r, idx) => {
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      refInst.setMatrixAt(idx, dummy.matrix);
    });
    group.add(refInst);

    // 5. Yellow-black chevron corner warning signs on outside of sharp turns (InstancedMesh)
    const chevrons = [];
    for (let i = 6; i < this.samples.length - 6; i += 5) {
      const sp = this.samples[i];
      if (Math.abs(sp.curvature) > 0.014) {
        // Outside of left turn (+curv) is RIGHT (+1); outside of right turn (-curv) is LEFT (-1).
        const outSide = sp.curvature > 0 ? 1 : -1;
        chevrons.push({
          x: sp.pos.x + sp.right.x * outSide * (hw + 0.85),
          y: sp.pos.y + 1.45,
          z: sp.pos.z + sp.right.z * outSide * (hw + 0.85),
          // Face back toward approaching cars
          yaw: Math.atan2(-sp.flatTangent.x, -sp.flatTangent.z),
          flipX: sp.curvature < 0 ? -1 : 1,
        });
      }
    }
    if (chevrons.length > 0) {
      const chevTex = this._createChevronTexture(THREE);
      const chevGeo = new THREE.PlaneGeometry(1.15, 0.85);
      const chevMat = new THREE.MeshBasicMaterial({ map: chevTex, side: THREE.DoubleSide });
      const chevInst = new THREE.InstancedMesh(chevGeo, chevMat, chevrons.length);
      chevrons.forEach((c, idx) => {
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, c.yaw, 0);
        dummy.scale.set(c.flipX, 1, 1);
        dummy.updateMatrix();
        chevInst.setMatrixAt(idx, dummy.matrix);
      });
      group.add(chevInst);
    }

    // 6. Lightweight low-poly stylized pine/cedar trees (2 InstancedMeshes total: trunks + canopies)
    const treeTransforms = [];
    for (let i = 0; i < this.samples.length; i += 4) {
      const sp = this.samples[i];
      for (const side of [-1, 1]) {
        if (rand() < 0.32) continue;
        const dist = hw + 6.5 + rand() * 14.0;
        const scale = 0.85 + rand() * 1.15;
        const dy = side === -1 ? (dist - hw) * 0.55 : -(dist - hw) * 0.48;
        treeTransforms.push({
          x: sp.pos.x + sp.right.x * side * dist + (rand() - 0.5) * 2.0,
          y: sp.pos.y + dy,
          z: sp.pos.z + sp.right.z * side * dist + (rand() - 0.5) * 2.0,
          rotY: rand() * Math.PI * 2,
          scale,
        });
      }
    }
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 5);
    trunkGeo.translate(0, 1.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 1.0 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);

    const canopyGeo = new THREE.ConeGeometry(2.3, 6.8, 6);
    canopyGeo.translate(0, 5.4, 0);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x224a37,
      roughness: 0.95,
      flatShading: true,
    });
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeTransforms.length);

    treeTransforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      canopyInst.setMatrixAt(idx, dummy.matrix);
    });
    group.add(trunkInst);
    group.add(canopyInst);

    // 7. Sodium-vapor streetlamps at start, finish & hairpin apexes (zero extra PointLights!)
    const lampList = [];
    for (let i = 0; i < this.samples.length; i += 28) {
      const sp = this.samples[i];
      const nearStartOrEnd = sp.s < 90 || sp.s > this.finishS - 70;
      const onHairpin = Math.abs(sp.curvature) > 0.017;
      if (nearStartOrEnd || onHairpin) {
        const side = onHairpin ? (sp.curvature > 0 ? 1 : -1) : ((i / 28) % 2 === 0 ? -1 : 1);
        lampList.push({ sp, side });
      }
    }
    if (lampList.length > 0) {
      const lpPoleGeo = new THREE.CylinderGeometry(0.09, 0.13, 6.8, 5);
      lpPoleGeo.translate(0, 3.4, 0);
      const lpPoleMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.6, metalness: 0.5 });
      const lpPoleInst = new THREE.InstancedMesh(lpPoleGeo, lpPoleMat, lampList.length);

      const lpHeadGeo = new THREE.BoxGeometry(0.9, 0.18, 0.35);
      const lpHeadMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
      const lpHeadInst = new THREE.InstancedMesh(lpHeadGeo, lpHeadMat, lampList.length);

      const glowTex = this._createGlowTexture(THREE, '#ffb85c');
      const glowMat = new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      lampList.forEach(({ sp, side }, idx) => {
        const px = sp.pos.x + sp.right.x * side * (hw + 0.9);
        const pz = sp.pos.z + sp.right.z * side * (hw + 0.9);
        const py = sp.pos.y;
        dummy.position.set(px, py, pz);
        dummy.rotation.set(0, sp.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lpPoleInst.setMatrixAt(idx, dummy.matrix);

        const hx = sp.pos.x + sp.right.x * side * (hw - 0.5);
        const hz = sp.pos.z + sp.right.z * side * (hw - 0.5);
        dummy.position.set(hx, py + 6.75, hz);
        dummy.rotation.set(0, sp.yaw + Math.PI * 0.5, 0);
        dummy.updateMatrix();
        lpHeadInst.setMatrixAt(idx, dummy.matrix);

        const sprite = new THREE.Sprite(glowMat);
        sprite.position.set(hx, py + 6.6, hz);
        sprite.scale.set(8.5, 8.5, 1);
        group.add(sprite);
      });
      group.add(lpPoleInst);
      group.add(lpHeadInst);
    }

    // 8. Start Gate & Finish Gantry
    const buildGantry = (sPos, title, accent, checkered) => {
      const sp = this.sampleAtS(sPos);
      const gantry = new THREE.Group();
      gantry.position.set(sp.pos.x, sp.pos.y, sp.pos.z);
      gantry.rotation.y = sp.yaw;

      const pillarGeo = new THREE.BoxGeometry(0.45, 7.2, 0.45);
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x333b4a, roughness: 0.5, metalness: 0.6 });
      const leftP = new THREE.Mesh(pillarGeo, pillarMat);
      leftP.position.set(-(hw + 0.6), 3.6, 0);
      const rightP = new THREE.Mesh(pillarGeo, pillarMat);
      rightP.position.set(hw + 0.6, 3.6, 0);
      gantry.add(leftP, rightP);

      const bannerTex = this._createBannerTexture(THREE, title, accent, checkered);
      const bannerGeo = new THREE.BoxGeometry(this.roadWidth + 1.4, 1.55, 0.35);
      const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex });
      const banner = new THREE.Mesh(bannerGeo, bannerMat);
      banner.position.set(0, 6.2, 0);
      gantry.add(banner);

      // Painted ground line across road
      const lineGeo = new THREE.PlaneGeometry(this.roadWidth - 0.4, checkered ? 1.8 : 0.7);
      const lineCanvas = document.createElement('canvas');
      lineCanvas.width = 256;
      lineCanvas.height = 32;
      const lctx = lineCanvas.getContext('2d');
      if (checkered) {
        for (let i = 0; i < 16; i++) {
          for (let j = 0; j < 2; j++) {
            lctx.fillStyle = (i + j) % 2 === 0 ? '#f8fafc' : '#111318';
            lctx.fillRect(i * 16, j * 16, 16, 16);
          }
        }
      } else {
        lctx.fillStyle = '#f8fafc';
        lctx.fillRect(0, 0, 256, 32);
      }
      const lineTex = new THREE.CanvasTexture(lineCanvas);
      lineTex.colorSpace = THREE.SRGBColorSpace;
      const lineMesh = new THREE.Mesh(
        lineGeo,
        new THREE.MeshBasicMaterial({ map: lineTex, side: THREE.DoubleSide }),
      );
      lineMesh.rotation.x = -Math.PI / 2;
      lineMesh.position.set(0, 0.04, 0);
      gantry.add(lineMesh);

      return gantry;
    };

    group.add(buildGantry(this.startS, 'MT. AKINA START', '#fbbf24', false));
    group.add(buildGantry(this.finishS, 'FINISH', '#f8fafc', true));

    // 9. Distant twinkling valley city lights (1 Points draw call)
    const cityCount = 380;
    const cityPositions = new Float32Array(cityCount * 3);
    const cityColors = new Float32Array(cityCount * 3);
    const palette = [
      [1.0, 0.78, 0.42],
      [0.95, 0.96, 1.0],
      [0.55, 0.78, 1.0],
      [1.0, 0.48, 0.32],
    ];
    for (let i = 0; i < cityCount; i++) {
      cityPositions[i * 3 + 0] = (rand() - 0.5) * 900;
      cityPositions[i * 3 + 1] = -38 + rand() * 14;
      cityPositions[i * 3 + 2] = -2050 - rand() * 650;
      const col = palette[Math.floor(rand() * palette.length)];
      cityColors[i * 3 + 0] = col[0];
      cityColors[i * 3 + 1] = col[1];
      cityColors[i * 3 + 2] = col[2];
    }
    const cityGeo = new THREE.BufferGeometry();
    cityGeo.setAttribute('position', new THREE.BufferAttribute(cityPositions, 3));
    cityGeo.setAttribute('color', new THREE.BufferAttribute(cityColors, 3));
    const cityMat = new THREE.PointsMaterial({
      size: 6.5,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      fog: false,
    });
    group.add(new THREE.Points(cityGeo, cityMat));

    return {
      group,
      minimapPoints: this.getMinimapPoints(6),
    };
  }
}
