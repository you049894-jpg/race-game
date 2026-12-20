/**
 * TOUGE RUSH - Lightweight 3D Renderer, JDM Car Meshes, Pooled FX & Dynamic Cameras.
 * Optimized for smooth 60fps in-browser: no shadow maps, minimal draw calls, pooled sprites.
 *
 * Car orientation convention:
 *   - Front faces +Z, rear faces -Z, roof +Y.
 *   - Group rotates by yaw around Y axis.
 */

import * as THREE from 'three';
import { TrafficManager } from './traffic.js';
import { CockpitRig } from './cockpit.js';

function createSoftCircleTexture(inner = 'rgba(220,225,235,0.8)', outer = 'rgba(220,225,235,0)') {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function createShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 112);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.38)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  return new THREE.CanvasTexture(canvas);
}

const SHARED_SHADOW_TEX = createShadowTexture();
const SHARED_TAIL_GLOW_TEX = createSoftCircleTexture('rgba(255,40,40,0.9)', 'rgba(255,20,20,0)');
const SHARED_HEAD_GLOW_TEX = createSoftCircleTexture('rgba(255,244,214,0.85)', 'rgba(255,230,180,0)');
const SHARED_SMOKE_TEX = createSoftCircleTexture('rgba(220,224,235,0.55)', 'rgba(200,206,220,0)');
const SHARED_SPARK_TEX = createSoftCircleTexture('rgba(255,210,110,1)', 'rgba(255,120,20,0)');

/**
 * Builds an unmistakably JDM stylized low-poly 3D car mesh tailored to spec.id.
 * Returns { root, bodyGroup, frontWheelPivots, wheelMeshes, tailMats, tailGlows, brakeBoost }.
 */
export function createCarMesh(THREE_NS, spec, colorOverride = null) {
  const T = THREE_NS || THREE;
  const root = new T.Group();
  const bodyGroup = new T.Group();
  root.add(bodyGroup);

  const mainColor = new T.Color(colorOverride || spec.color);
  const bodyMat = new T.MeshStandardMaterial({
    color: mainColor,
    roughness: 0.34,
    metalness: 0.42,
  });
  const blackTrimMat = new T.MeshStandardMaterial({
    color: 0x13161b,
    roughness: 0.65,
    metalness: 0.25,
  });
  const glassMat = new T.MeshStandardMaterial({
    color: 0x111a28,
    roughness: 0.14,
    metalness: 0.85,
  });
  const wheelMat = new T.MeshStandardMaterial({ color: 0x191b20, roughness: 0.9 });
  const rimMat = new T.MeshStandardMaterial({
    color: spec.id === 'trueno86' ? 0xd4d7dd : spec.id === 'fd3s' ? 0xcab98b : 0x9aa3af,
    roughness: 0.32,
    metalness: 0.78,
  });

  // Soft contact shadow directly under car.
  const shadowMesh = new T.Mesh(
    new T.PlaneGeometry(2.35, 4.9),
    new T.MeshBasicMaterial({
      map: SHARED_SHADOW_TEX,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.04;
  root.add(shadowMesh);

  // Dimensions tuned per JDM chassis
  const is86 = spec.id === 'trueno86';
  const isFD = spec.id === 'fd3s';
  const width = is86 ? 1.68 : isFD ? 1.78 : 1.78;
  const length = is86 ? 4.18 : isFD ? 4.26 : 4.48;
  const lowerH = is86 ? 0.46 : isFD ? 0.42 : 0.48;

  // Lower body chassis
  const lowerChassis = new T.Mesh(
    new T.BoxGeometry(width, lowerH, length),
    is86 ? blackTrimMat : bodyMat,
  );
  lowerChassis.position.set(0, 0.42, 0);
  bodyGroup.add(lowerChassis);

  // Upper body beltline (panda white upper on AE86!)
  const upperH = is86 ? 0.34 : isFD ? 0.30 : 0.32;
  const upperBody = new T.Mesh(
    new T.BoxGeometry(width * 0.985, upperH, length * 0.96),
    bodyMat,
  );
  upperBody.position.set(0, 0.42 + lowerH * 0.5 + upperH * 0.38, -0.02);
  bodyGroup.add(upperBody);

  // Sloped carbon/black hood on AE86 (iconic panda look!)
  const hood = new T.Mesh(
    new T.BoxGeometry(width * 0.92, 0.08, length * 0.36),
    is86 ? blackTrimMat : bodyMat,
  );
  hood.position.set(0, 0.80, length * 0.28);
  hood.rotation.x = 0.09;
  bodyGroup.add(hood);

  // Cabin greenhouse
  const cabinW = width * 0.83;
  const cabinL = is86 ? 2.05 : isFD ? 1.72 : 1.88;
  const cabinH = is86 ? 0.48 : isFD ? 0.40 : 0.45;
  const cabinZ = is86 ? -0.34 : isFD ? -0.22 : -0.18;

  const cabinGlass = new T.Mesh(
    new T.BoxGeometry(cabinW, cabinH, cabinL),
    glassMat,
  );
  cabinGlass.position.set(0, 0.96 + cabinH * 0.24, cabinZ);
  bodyGroup.add(cabinGlass);

  // Roof cap
  const roof = new T.Mesh(
    new T.BoxGeometry(cabinW * 0.96, 0.08, cabinL * (is86 ? 0.86 : 0.72)),
    bodyMat,
  );
  roof.position.set(0, 0.96 + cabinH * 0.72, cabinZ - (is86 ? 0.08 : 0.02));
  bodyGroup.add(roof);

  // Front & rear bumpers / aero lip
  const frontLip = new T.Mesh(
    new T.BoxGeometry(width * 1.02, 0.14, 0.26),
    blackTrimMat,
  );
  frontLip.position.set(0, 0.24, length * 0.50);
  bodyGroup.add(frontLip);

  const rearDiff = new T.Mesh(
    new T.BoxGeometry(width * 0.98, 0.14, 0.24),
    blackTrimMat,
  );
  rearDiff.position.set(0, 0.26, -length * 0.49);
  bodyGroup.add(rearDiff);

  // Exhaust tip
  const exhaust = new T.Mesh(
    new T.CylinderGeometry(0.06, 0.07, 0.28, 8),
    new T.MeshStandardMaterial({ color: 0xb0b8c4, metalness: 0.9, roughness: 0.2 }),
  );
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(width * 0.28, 0.23, -length * 0.52);
  bodyGroup.add(exhaust);

  // Iconic rear wing / spoiler tailored per car
  if (isFD || !is86) {
    const wingY = isFD ? 1.04 : 1.12;
    const wingZ = -length * 0.44;
    const wingBlade = new T.Mesh(
      new T.BoxGeometry(width * 0.98, 0.07, 0.30),
      isFD ? bodyMat : blackTrimMat,
    );
    wingBlade.position.set(0, wingY, wingZ);
    wingBlade.rotation.x = -0.10;
    const strutGeo = new T.BoxGeometry(0.08, 0.26, 0.16);
    const strutL = new T.Mesh(strutGeo, blackTrimMat);
    strutL.position.set(-width * 0.34, wingY - 0.14, wingZ);
    const strutR = new T.Mesh(strutGeo, blackTrimMat);
    strutR.position.set(width * 0.34, wingY - 0.14, wingZ);
    bodyGroup.add(wingBlade, strutL, strutR);
  } else {
    // AE86 subtle black rear hatch ducktail lip
    const lip = new T.Mesh(new T.BoxGeometry(width * 0.90, 0.10, 0.22), blackTrimMat);
    lip.position.set(0, 0.87, -length * 0.46);
    lip.rotation.x = -0.22;
    bodyGroup.add(lip);
  }

  // Headlights (emissive warm xenon) + pop-up pods on AE86/FD
  const headMat = new T.MeshBasicMaterial({ color: 0xfff5d6 });
  const headOffsets = [-width * 0.33, width * 0.33];
  headOffsets.forEach((hx) => {
    const hl = new T.Mesh(new T.BoxGeometry(0.32, 0.14, 0.08), headMat);
    hl.position.set(hx, 0.62, length * 0.50);
    bodyGroup.add(hl);

    const hGlow = new T.Sprite(
      new T.SpriteMaterial({
        map: SHARED_HEAD_GLOW_TEX,
        transparent: true,
        opacity: 0.72,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    hGlow.position.set(hx, 0.62, length * 0.55);
    hGlow.scale.set(0.95, 0.95, 1);
    bodyGroup.add(hGlow);
  });

  // Translucent ground headlight beams pointing forward (+Z)
  const beamGeo = new T.PlaneGeometry(3.4, 18.0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 128;
  const bctx = beamCanvas.getContext('2d');
  const bGrad = bctx.createLinearGradient(0, 128, 0, 0);
  bGrad.addColorStop(0, 'rgba(255,244,210,0.34)');
  bGrad.addColorStop(0.55, 'rgba(255,240,195,0.12)');
  bGrad.addColorStop(1, 'rgba(255,240,195,0)');
  bctx.fillStyle = bGrad;
  bctx.beginPath();
  bctx.moveTo(20, 128);
  bctx.lineTo(44, 128);
  bctx.lineTo(64, 0);
  bctx.lineTo(0, 0);
  bctx.closePath();
  bctx.fill();
  const beamTex = new T.CanvasTexture(beamCanvas);
  const beamMesh = new T.Mesh(
    beamGeo,
    new T.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  beamMesh.position.set(0, 0.08, length * 0.5 + 8.8);
  bodyGroup.add(beamMesh);

  // Taillights (brighten sharply when braking!)
  const tailMats = [];
  const tailGlows = [];
  const tailMatBase = new T.MeshBasicMaterial({ color: 0xaa1111 });
  const tailCoords = spec.id === 'r32gtr'
    // Iconic Skyline twin round taillights
    ? [[-0.58, 0.62], [-0.36, 0.62], [0.36, 0.62], [0.58, 0.62]]
    : [[-0.54, 0.64], [0.54, 0.64]];

  tailCoords.forEach(([tx, ty]) => {
    const tMat = tailMatBase.clone();
    tailMats.push(tMat);
    const tGeo = spec.id === 'r32gtr'
      ? new T.CylinderGeometry(0.08, 0.08, 0.08, 10)
      : new T.BoxGeometry(0.42, 0.13, 0.08);
    const tl = new T.Mesh(tGeo, tMat);
    if (spec.id === 'r32gtr') tl.rotation.x = Math.PI / 2;
    tl.position.set(tx, ty, -length * 0.50);
    bodyGroup.add(tl);

    const glowMat = new T.SpriteMaterial({
      map: SHARED_TAIL_GLOW_TEX,
      transparent: true,
      opacity: 0.35,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const glow = new T.Sprite(glowMat);
    glow.position.set(tx, ty, -length * 0.55);
    glow.scale.set(0.95, 0.75, 1);
    tailGlows.push(glow);
    bodyGroup.add(glow);
  });

  // Wheels (front pair pivoted for steering visual)
  const frontWheelPivots = [];
  const wheelMeshes = [];
  const wheelZFront = spec.wheelbase * 0.52;
  const wheelZRear = -spec.wheelbase * 0.50;
  const wheelX = width * 0.48;
  const wheelR = spec.wheelRadius || 0.31;

  const tireGeo = new T.CylinderGeometry(wheelR, wheelR, 0.24, 14);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new T.CylinderGeometry(wheelR * 0.62, wheelR * 0.62, 0.26, 8);
  rimGeo.rotateZ(Math.PI / 2);

  [
    [-wheelX, wheelZFront, true],
    [wheelX, wheelZFront, true],
    [-wheelX, wheelZRear, false],
    [wheelX, wheelZRear, false],
  ].forEach(([wx, wz, isFront]) => {
    const pivot = new T.Group();
    pivot.position.set(wx, wheelR, wz);
    const wheel = new T.Group();
    const tire = new T.Mesh(tireGeo, wheelMat);
    const rim = new T.Mesh(rimGeo, rimMat);
    wheel.add(tire, rim);
    pivot.add(wheel);
    root.add(pivot);
    wheelMeshes.push(wheel);
    if (isFront) frontWheelPivots.push(pivot);
  });

  // Helper to update dynamic brake lights, wheel steer/spin & body roll/pitch.
  const setVisualState = (state) => {
    const braking = Boolean(state.braking);
    bodyGroup.rotation.x = state.pitch || 0;
    bodyGroup.rotation.z = state.roll || 0;

    frontWheelPivots.forEach((p) => {
      p.rotation.y = state.steerAngle || 0;
    });
    wheelMeshes.forEach((w) => {
      w.rotation.x = state.wheelSpin || 0;
    });

    const tailHex = braking ? 0xff2222 : 0x8f0d0d;
    const glowOp = braking ? 0.92 : 0.28;
    const glowScale = braking ? 1.55 : 0.85;
    tailMats.forEach((m) => m.color.setHex(tailHex));
    tailGlows.forEach((g) => {
      g.material.opacity = glowOp;
      g.scale.set(glowScale, glowScale * 0.72, 1);
    });
  };

  return {
    root,
    bodyGroup,
    frontWheelPivots,
    wheelMeshes,
    setVisualState,
    rearWheelOffsets: [
      { x: -wheelX, z: wheelZRear },
      { x: wheelX, z: wheelZRear },
    ],
  };
}

export class GameScene {
  constructor(container, track) {
    this.container = container;
    this.track = track;
    this.cameraMode = 0; // 0: Cockpit (default), 1: Chase
    this.mirrorEco = false;
    this.frameCount = 0;
    this.camPos = new THREE.Vector3(0, 168, 12);
    this.camLook = new THREE.Vector3(0, 163, -20);
    this.remoteCars = new Map();
    this.playerCar = null;
    this.cockpit = null;
    this.playerSpec = null;
    this.smokePool = [];
    this.smokeCursor = 0;
    this.sparkPool = [];
    this.sparkCursor = 0;
    this.smokeTimer = 0;
    this.shakeAmount = 0;
    this.menuOrbitAngle = 0;
    this.trackGroup = null;
    this.trafficManager = null;

    this._initRenderer();
    this._initLightsAndSky();
    this.setTrack(this.track, null);
    this._initFxPools();
    this._bindResize();
  }

  setTrack(track, trafficSeed = null) {
    this.track = track;
    if (this.trackGroup) {
      this.scene.remove(this.trackGroup);
      this.trackGroup = null;
    }
    if (this.trafficManager) {
      this.scene.remove(this.trafficManager.group);
      this.trafficManager = null;
    }

    const { group, minimapPoints } = this.track.buildSceneObjects(THREE);
    this.trackGroup = group;
    this.scene.add(this.trackGroup);
    this.minimapPoints = minimapPoints;

    // Apply course-specific atmosphere (Daytime sunny city vs Night residential vs Night touge)
    if (this.track.isDaytime) {
      this.scene.background.setHex(0x88c4f8);
      this.scene.fog.color.setHex(0xaad5fa);
      this.scene.fog.density = 0.00105;
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0xdaf0ff);
        this.hemiLight.groundColor.setHex(0x5a6572);
        this.hemiLight.intensity = 1.45;
      }
      if (this.moonLight) {
        this.moonLight.color.setHex(0xfff6e5);
        this.moonLight.intensity = 2.35;
      }
      if (this.nightSkyGroup) this.nightSkyGroup.visible = false;
      if (this.headSpot) this.headSpot.intensity = 0;
      if (this.carFillLight) this.carFillLight.intensity = 0;
      this.renderer.toneMappingExposure = 1.12;
      if (this.track.hasTraffic) {
        const seed = trafficSeed != null ? trafficSeed : 202612;
        this.trafficManager = new TrafficManager(THREE, this.track, seed);
        this.scene.add(this.trafficManager.group);
      }
    } else if (this.track.courseId === 'residential') {
      this.scene.background.setHex(0x0e1528);
      this.scene.fog.color.setHex(0x0e1528);
      this.scene.fog.density = 0.0018;
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0x9cb8f0);
        this.hemiLight.groundColor.setHex(0x32394a);
        this.hemiLight.intensity = 1.9;
      }
      if (this.moonLight) {
        this.moonLight.color.setHex(0xffe9c8);
        this.moonLight.intensity = 1.45;
      }
      if (this.nightSkyGroup) this.nightSkyGroup.visible = true;
      if (this.headSpot) this.headSpot.intensity = 4.8;
      if (this.carFillLight) this.carFillLight.intensity = 1.1;
      this.renderer.toneMappingExposure = 1.32;
      if (this.track.hasTraffic) {
        const seed = trafficSeed != null ? trafficSeed : 202612;
        this.trafficManager = new TrafficManager(THREE, this.track, seed);
        this.scene.add(this.trafficManager.group);
      }
    } else {
      this.scene.background.setHex(0x0d1526);
      this.scene.fog.color.setHex(0x0d1526);
      this.scene.fog.density = 0.0022;
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0x88aae8);
        this.hemiLight.groundColor.setHex(0x2a3345);
        this.hemiLight.intensity = 1.75;
      }
      if (this.moonLight) {
        this.moonLight.color.setHex(0xdbe8ff);
        this.moonLight.intensity = 1.45;
      }
      if (this.nightSkyGroup) this.nightSkyGroup.visible = true;
      if (this.headSpot) this.headSpot.intensity = 4.8;
      if (this.carFillLight) this.carFillLight.intensity = 1.1;
      this.renderer.toneMappingExposure = 1.32;
    }
  }

  resetTraffic(seed) {
    if (this.trafficManager) {
      this.scene.remove(this.trafficManager.group);
      this.trafficManager = null;
    }
    if (this.track && this.track.hasTraffic) {
      this.trafficManager = new TrafficManager(THREE, this.track, seed);
      this.scene.add(this.trafficManager.group);
    }
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d1526);
    this.scene.fog = new THREE.FogExp2(0x0d1526, 0.0022);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.1, 3200);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.32;

    this.container.appendChild(this.renderer.domElement);
  }

  _initLightsAndSky() {
    // Cool night-touge ambient fill so mountain silhouettes & asphalt stay clearly readable.
    this.hemiLight = new THREE.HemisphereLight(0x88aae8, 0x2a3345, 1.75);
    this.scene.add(this.hemiLight);

    // Moonlight directional light (no shadow map for performance).
    this.moonLight = new THREE.DirectionalLight(0xdbe8ff, 1.45);
    this.moonLight.position.set(120, 260, 80);
    this.scene.add(this.moonLight);

    // Night sky group (moon disc + starfield) toggled off on daytime routes
    this.nightSkyGroup = new THREE.Group();
    const moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(28, 20),
      new THREE.MeshBasicMaterial({ color: 0xe6eeff, fog: false }),
    );
    moonDisc.position.set(-420, 460, -2100);
    this.nightSkyGroup.add(moonDisc);

    const starCount = 420;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 2100;
      starPos[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 80;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 850;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xdbe6ff, size: 3.2, sizeAttenuation: false, fog: false }),
    );
    this.nightSkyGroup.add(stars);
    this.scene.add(this.nightSkyGroup);

    // Single lightweight SpotLight attached to the player's car illuminating the road ahead (decay=0 for r170 readability).
    this.headSpot = new THREE.SpotLight(0xfff4d6, 4.8, 120, Math.PI / 4.0, 0.55, 0);
    this.headSpotTarget = new THREE.Object3D();
    this.scene.add(this.headSpot);
    this.scene.add(this.headSpotTarget);
    this.headSpot.target = this.headSpotTarget;

    // Subtle local fill light above the player car so chassis & nearby lane markings stay crisp.
    this.carFillLight = new THREE.PointLight(0xdce8ff, 1.1, 18, 0);
    this.scene.add(this.carFillLight);
  }

  _initFxPools() {
    // Pooled tire drift smoke sprites (60 sprites, zero GC churn)
    for (let i = 0; i < 60; i++) {
      const mat = new THREE.SpriteMaterial({
        map: SHARED_SMOKE_TEX,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.smokePool.push({ sprite, life: 0, maxLife: 0.7, vx: 0, vy: 0, vz: 0, size: 0.8 });
    }

    // Pooled guardrail sparks (30 sprites)
    for (let i = 0; i < 30; i++) {
      const mat = new THREE.SpriteMaterial({
        map: SHARED_SPARK_TEX,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.sparkPool.push({ sprite, life: 0, maxLife: 0.28, vx: 0, vy: 0, vz: 0 });
    }
  }

  _bindResize() {
    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);
  }

  setPlayerCar(spec, colorOverride = null) {
    if (this.playerCar) {
      this.scene.remove(this.playerCar.root);
    }
    this.playerSpec = spec;
    this.playerCar = createCarMesh(THREE, spec, colorOverride || spec.color);
    this.scene.add(this.playerCar.root);

    if (!this.cockpit) {
      this.cockpit = new CockpitRig(THREE, spec);
      this.cockpit.root.visible = false;
      this.scene.add(this.cockpit.root);
    } else {
      this.cockpit.setCarSpec(spec);
    }
  }

  toggleMirrorEco() {
    this.mirrorEco = !this.mirrorEco;
    return this.mirrorEco;
  }

  cycleCamera() {
    this.cameraMode = (this.cameraMode + 1) % 2;
    return this.cameraMode;
  }

  getCameraModeName() {
    return this.cameraMode === 0 ? 'COCKPIT' : 'CHASE';
  }

  snapCameraToCar(physics) {
    if (!physics) return;
    if (this.cameraMode === 0 && this.cockpit) {
      this.cockpit.updateTransform(physics);
      const { ex, ey, ez, tx, ty, tz } = this.cockpit.getEyeWorldTransform(physics);
      this.camPos.set(ex, ey, ez);
      this.camLook.set(tx, ty, tz);
      this.camera.fov = 64;
    } else {
      const sinY = Math.sin(physics.yaw);
      const cosY = Math.cos(physics.yaw);
      this.camPos.set(physics.x - sinY * 6.9, physics.y + 2.68, physics.z - cosY * 6.9);
      this.camLook.set(physics.x + sinY * 9.0, physics.y + 1.15, physics.z + cosY * 9.0);
      this.camera.fov = 60;
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camera.updateProjectionMatrix();
  }

  emitSparks(pos, strength = 0.6) {
    const count = Math.min(12, Math.max(4, Math.floor(strength * 14)));
    this.shakeAmount = Math.max(this.shakeAmount, Math.min(0.42, strength * 0.35));
    for (let i = 0; i < count; i++) {
      const p = this.sparkPool[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkPool.length;
      p.sprite.position.set(
        pos.x + (Math.random() - 0.5) * 0.4,
        pos.y + (Math.random() - 0.5) * 0.25,
        pos.z + (Math.random() - 0.5) * 0.4,
      );
      p.vx = (Math.random() - 0.5) * 14;
      p.vy = 2.5 + Math.random() * 6.5;
      p.vz = (Math.random() - 0.5) * 14;
      p.maxLife = 0.22 + Math.random() * 0.22;
      p.life = p.maxLife;
      p.sprite.scale.set(0.45, 0.45, 1);
      p.sprite.visible = true;
    }
  }

  _emitTireSmoke(x, y, z, intensity) {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;
    p.sprite.position.set(x, y + 0.18, z);
    p.vx = (Math.random() - 0.5) * 1.4;
    p.vy = 0.7 + Math.random() * 0.9;
    p.vz = (Math.random() - 0.5) * 1.4;
    p.maxLife = 0.55 + intensity * 0.35;
    p.life = p.maxLife;
    p.size = 0.75 + intensity * 0.6;
    p.sprite.scale.set(p.size, p.size, 1);
    p.sprite.visible = true;
  }

  _updateFx(dt, physics) {
    // Emit smoke behind rear tires when drifting.
    if (physics && physics.driftIntensity > 0.14 && this.playerCar) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = Math.max(0.025, 0.065 - physics.driftIntensity * 0.035);
        const sinY = Math.sin(physics.yaw);
        const cosY = Math.cos(physics.yaw);
        for (const off of this.playerCar.rearWheelOffsets) {
          const wx = physics.x + off.x * cosY + off.z * sinY;
          const wz = physics.z - off.x * sinY + off.z * cosY;
          this._emitTireSmoke(wx, physics.y, wz, physics.driftIntensity);
        }
      }
    }

    for (const p of this.smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        continue;
      }
      const ratio = p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const scale = p.size * (1 + (1 - ratio) * 2.2);
      p.sprite.scale.set(scale, scale, 1);
      p.sprite.material.opacity = ratio * 0.42;
    }

    for (const s of this.sparkPool) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.sprite.visible = false;
        continue;
      }
      s.vy -= 18 * dt;
      s.sprite.position.x += s.vx * dt;
      s.sprite.position.y += s.vy * dt;
      s.sprite.position.z += s.vz * dt;
      const ratio = s.life / s.maxLife;
      s.sprite.material.opacity = ratio;
      const sz = 0.25 + ratio * 0.35;
      s.sprite.scale.set(sz, sz, 1);
    }

    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 1.4);
  }

  upsertRemoteCar(playerId, spec, color, name) {
    const existing = this.remoteCars.get(playerId);
    if (existing && existing.specId === spec.id && existing.color === color) {
      existing.name = name;
      return;
    }
    if (existing) {
      this.scene.remove(existing.mesh.root);
    }
    const mesh = createCarMesh(THREE, spec, color || spec.color);
    this.scene.add(mesh.root);
    this.remoteCars.set(playerId, {
      id: playerId,
      specId: spec.id,
      color: color || spec.color,
      name: name || 'RIVAL',
      mesh,
      wheelSpin: 0,
    });
  }

  syncRemoteRoster(players, myId, carSpecs) {
    const activeIds = new Set();
    for (const p of players) {
      if (p.id === myId) continue;
      activeIds.add(p.id);
      const spec = carSpecs[p.carId] || carSpecs.trueno86;
      this.upsertRemoteCar(p.id, spec, p.color, p.name);
    }
    for (const [id, entry] of this.remoteCars.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.mesh.root);
        this.remoteCars.delete(id);
      }
    }
  }

  clearRemoteCars() {
    for (const entry of this.remoteCars.values()) {
      this.scene.remove(entry.mesh.root);
    }
    this.remoteCars.clear();
  }

  updateRemoteCars(dt, remoteStates) {
    const labels = [];
    const proj = new THREE.Vector3();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    for (const [id, entry] of this.remoteCars.entries()) {
      const st = remoteStates.get(id);
      if (!st) {
        entry.mesh.root.visible = false;
        continue;
      }
      entry.mesh.root.visible = true;
      entry.mesh.root.position.set(st.x, st.y, st.z);
      entry.mesh.root.rotation.y = st.yaw;
      entry.wheelSpin += (st.sp / 3.6) * dt * 3.1;
      entry.mesh.setVisualState({
        braking: Boolean(st.b),
        steerAngle: st.st || 0,
        wheelSpin: entry.wheelSpin,
        pitch: st.pt || 0,
        roll: st.rl || 0,
      });

      // Emit light smoke for drifting rivals!
      if ((st.d || 0) > 0.2 && Math.random() < dt * 16) {
        this._emitTireSmoke(st.x, st.y, st.z, st.d);
      }

      // Project floating name tag above remote car.
      proj.set(st.x, st.y + 2.25, st.z);
      const dist = this.camera.position.distanceTo(proj);
      proj.project(this.camera);
      if (proj.z < 1 && proj.x > -1.08 && proj.x < 1.08 && proj.y > -1.08 && proj.y < 1.08 && dist < 240) {
        labels.push({
          id,
          name: entry.name,
          color: entry.color,
          x: (proj.x * 0.5 + 0.5) * w,
          y: (-proj.y * 0.5 + 0.5) * h,
          dist: Math.round(dist),
        });
      }
    }
    return labels;
  }

  render(dt, physics, isMenu = false) {
    this.frameCount++;
    this._updateFx(dt, isMenu ? null : physics);

    if (this.playerCar && physics) {
      this.playerCar.root.position.set(physics.x, physics.y, physics.z);
      this.playerCar.root.rotation.y = physics.yaw;
      this.playerCar.setVisualState({
        braking: physics.braking,
        steerAngle: physics.steerAngle,
        wheelSpin: physics.wheelSpin,
        pitch: physics.pitch,
        roll: physics.roll,
      });

      const sinY = Math.sin(physics.yaw);
      const cosY = Math.cos(physics.yaw);
      this.headSpot.position.set(physics.x + sinY * 1.9, physics.y + 1.05, physics.z + cosY * 1.9);
      this.headSpotTarget.position.set(physics.x + sinY * 34, physics.y - 0.8, physics.z + cosY * 34);
      this.carFillLight.position.set(physics.x, physics.y + 3.2, physics.z);
    }

    if (isMenu && physics) {
      if (this.playerCar) this.playerCar.root.visible = true;
      if (this.cockpit) this.cockpit.root.visible = false;

      this.menuOrbitAngle += dt * 0.24;
      const radius = 8.4;
      const tx = physics.x + Math.sin(this.menuOrbitAngle + 0.6) * radius;
      const tz = physics.z + Math.cos(this.menuOrbitAngle + 0.6) * radius;
      const ty = physics.y + 2.65 + Math.sin(this.menuOrbitAngle * 2) * 0.25;
      this.camPos.lerp(new THREE.Vector3(tx, ty, tz), Math.min(1, dt * 4));
      this.camLook.lerp(new THREE.Vector3(physics.x, physics.y + 0.9, physics.z), Math.min(1, dt * 4));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.camera.fov += (54 - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    } else if (physics && this.cameraMode === 0 && this.cockpit) {
      // Driver's Seat Cockpit View with 3 live optical mirrors!
      if (this.playerCar) this.playerCar.root.visible = false;
      this.cockpit.root.visible = true;
      this.cockpit.updateTransform(physics);

      // Render rear-view & side mirrors while hiding player's own chassis/cockpit
      this.cockpit.updateMirrors(
        this.renderer,
        this.scene,
        physics,
        [this.playerCar?.root, this.cockpit.root],
        this.frameCount,
        this.mirrorEco,
      );

      const { ex, ey, ez, tx, ty, tz } = this.cockpit.getEyeWorldTransform(physics);
      const sx = (Math.random() - 0.5) * this.shakeAmount * 0.28;
      const sy = (Math.random() - 0.5) * this.shakeAmount * 0.20;
      this.camera.position.set(ex + sx, ey + sy, ez);
      this.camera.lookAt(tx, ty, tz);

      let targetFov = 64 + Math.min(10, physics.speedKmh * 0.045);
      if (physics.boostTimer > 0) targetFov += 5.5;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
        this.camera.updateProjectionMatrix();
      }
    } else if (physics) {
      // Optional exterior Chase Cam
      if (this.playerCar) this.playerCar.root.visible = true;
      if (this.cockpit) this.cockpit.root.visible = false;

      const sinY = Math.sin(physics.yaw);
      const cosY = Math.cos(physics.yaw);
      const leftX = cosY;
      const leftZ = -sinY;
      const dist = 6.9;
      const height = 2.68;
      const velAngle = physics.speedMs > 5 ? Math.atan2(physics.vx, physics.vz) : physics.yaw;
      let diff = velAngle - physics.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const camYaw = physics.yaw + diff * 0.32;
      const desiredPos = new THREE.Vector3(
        physics.x - Math.sin(camYaw) * dist + leftX * (physics.slipAngle * -0.9),
        physics.y + height,
        physics.z - Math.cos(camYaw) * dist + leftZ * (physics.slipAngle * -0.9),
      );
      const desiredLook = new THREE.Vector3(
        physics.x + sinY * 9.0,
        physics.y + 1.15,
        physics.z + cosY * 9.0,
      );
      this.camPos.lerp(desiredPos, Math.min(1, dt * 8.5));
      this.camLook.lerp(desiredLook, Math.min(1, dt * 12));
      const sx = (Math.random() - 0.5) * this.shakeAmount;
      const sy = (Math.random() - 0.5) * this.shakeAmount * 0.7;
      this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
      this.camera.lookAt(this.camLook);

      let targetFov = 60 + Math.min(14, physics.speedKmh * 0.08);
      if (physics.boostTimer > 0) targetFov += 5.5;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
        this.camera.updateProjectionMatrix();
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
