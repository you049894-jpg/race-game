/**
 * TOUGE COCKPIT MOBILE - Vast Free-Roam Kart Circuit Builder (`free_circuit`).
 * Inspired by the user's uploaded kart circuit layout:
 *   - Huge 1040m x 680m open sunny circuit grounds (free to drive ANYWHERE inside the outer wall)
 *   - Crisp painted white-line circuit ribbon with red/white corner apex curbs & white direction arrows
 *   - Yellow start/finish arch & staggered starting grid slots on the main straight
 *   - Blue-roofed pit/paddock garage building & paved paddock apron (including Kids Kart area)
 *   - Blue/white diagonal striped runoff zones at fast corners & blue "A" corner marker
 *   - Outer concrete retaining wall & red/white tire stacks marking the true playable boundary
 */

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

function createGrassTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(424242);

  // Bright mowed circuit lawn stripes
  ctx.fillStyle = '#4e8a4a';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#5a9a54';
  for (let x = 0; x < 512; x += 64) {
    ctx.fillRect(x, 0, 32, 512);
  }
  // Subtle organic grain
  for (let i = 0; i < 4000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const g = 115 + Math.floor(rand() * 42);
    ctx.fillStyle = `rgba(60,${g},55,0.18)`;
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCircuitAsphaltTexture(THREE) {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(888111);

  ctx.fillStyle = '#434954';
  ctx.fillRect(0, 0, w, h);

  // Fine asphalt grain
  for (let i = 0; i < 9000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const v = 55 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle racing-line rubber wear down the middle
  const grad = ctx.createLinearGradient(110, 0, 402, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.35, 'rgba(18,20,26,0.22)');
  grad.addColorStop(0.65, 'rgba(18,20,26,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(110, 0, 292, h);

  // Crisp wide white course boundary lines on both edges
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(10, 0, 22, h);
  ctx.fillRect(w - 32, 0, 22, h);

  // Faint dashed centerline guide
  ctx.fillStyle = 'rgba(248,250,252,0.22)';
  ctx.fillRect(w * 0.5 - 4, 24, 8, 120);
  ctx.fillRect(w * 0.5 - 4, 280, 8, 120);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCurbTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 64, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRunoffStripeTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#3b82f6';
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - 232, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArrowTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 192);
  ctx.fillStyle = 'rgba(248,250,252,0.88)';
  ctx.beginPath();
  ctx.moveTo(64, 14);
  ctx.lineTo(116, 86);
  ctx.lineTo(82, 86);
  ctx.lineTo(82, 178);
  ctx.lineTo(46, 178);
  ctx.lineTo(46, 86);
  ctx.lineTo(12, 86);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTexture(THREE, text, bg, fg, circle = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = circle ? 256 : 96;
  const ctx = canvas.getContext('2d');
  if (circle) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.font = 'bold 148px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 136);
  } else {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = fg;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 50);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPitRoofTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#60a5fa';
  for (let x = 0; x < 256; x += 24) {
    ctx.fillRect(x, 0, 8, 128);
  }
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 10);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(5, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckeredLineTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  for (let x = 0; x < 32; x++) {
    for (let y = 0; y < 4; y++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#111827';
      ctx.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTrackWallTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  // Alternating red/white racing barrier bands running along the track (V axis = distance s)
  // U axis (x) maps bottom (0) to top (64) of the wall ribbon!
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 128, 64, 128);
  // Concrete base along bottom edge (low U)
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 14, 256);
  // Dark metallic top rail cap (high U)
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(54, 0, 10, 256);
  // Subtle panel seam
  ctx.fillStyle = 'rgba(15,23,42,0.35)';
  ctx.fillRect(0, 125, 64, 6);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildCircuitScene(THREE, track) {
  const group = new THREE.Group();
  const hw = track.halfWidth;
  const enclosed = !track.isFreeRoam;
  const bounds = track.freeRoamBounds || { minX: -505, maxX: 505, minZ: -325, maxZ: 325 };
  const dummy = new THREE.Object3D();

  // 1. Vast flat mowed lawn covering the entire free-roam circuit grounds (drivable everywhere!)
  const grassGeo = new THREE.PlaneGeometry(1400, 1000);
  grassGeo.rotateX(-Math.PI / 2);
  const grassMat = new THREE.MeshStandardMaterial({
    map: createGrassTexture(THREE),
    roughness: 0.96,
    metalness: 0.0,
  });
  const grassMesh = new THREE.Mesh(grassGeo, grassMat);
  grassMesh.position.y = -0.05;
  group.add(grassMesh);

  // Huge open asphalt paddock/practice apron beneath the entire circuit zone
  const apronGeo = new THREE.PlaneGeometry(820, 480);
  apronGeo.rotateX(-Math.PI / 2);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x3f4652,
    roughness: 0.9,
    metalness: 0.04,
  });
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.position.set(0, -0.02, 0);
  group.add(apronMesh);

  // Re-lay bright soft grass infield strips right inside the loop feel while remaining 100% drivable
  const infieldMat = new THREE.MeshStandardMaterial({
    color: 0x52914d,
    roughness: 0.98,
    side: THREE.DoubleSide,
  });
  const grassIslands = [
    { x: -175, z: 24, rx: 118, rz: 42 },
    { x: -120, z: -98, rx: 78, rz: 28 },
    { x: 115, z: -22, rx: 46, rz: 30 },
    { x: 255, z: -38, rx: 42, rz: 26 },
  ];
  for (const isl of grassIslands) {
    const g = new THREE.CircleGeometry(1, 20);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, infieldMat);
    m.scale.set(isl.rx, 1, isl.rz);
    m.position.set(isl.x, -0.005, isl.z);
    group.add(m);
  }

  // 2. Blue/white diagonal striped runoff zones (top-left & top-right corners from reference image!)
  const runoffMat = new THREE.MeshBasicMaterial({
    map: createRunoffStripeTexture(THREE),
    side: THREE.DoubleSide,
  });
  const addRunoff = (x, z, w, d, rotY = 0) => {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, runoffMat);
    m.position.set(x, 0.008, z);
    m.rotation.y = rotY;
    group.add(m);
  };
  addRunoff(-335, -142, 110, 68, -0.25);
  addRunoff(340, -110, 105, 68, 0.28);

  // 3. Main Closed-Loop Circuit Track Ribbon (white edge lines painted on crisp asphalt!)
  const asphaltTex = createCircuitAsphaltTexture(THREE);
  const roadGeo = track._buildRibbonGeometry(
    THREE,
    () => ({ lat: -hw, dy: 0.02 }),
    () => ({ lat: hw, dy: 0.02 }),
    (sp) => sp.s / 24.0,
    null,
    1,
  );
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.82,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(roadGeo, roadMat));

  // 4. Red/White Apex Curbs along corners (flush/flat so cars can ride over them smoothly!)
  {
    const positions = [];
    const uvArr = [];
    const indices = [];
    let vCount = 0;
    for (let i = 0; i < track.samples.length - 1; i++) {
      const s0 = track.samples[i];
      const s1 = track.samples[i + 1];
      if (Math.abs(s0.curvature) < 0.011) continue;
      const side = s0.curvature > 0 ? -1 : 1; // inside apex curb
      const latIn = side * (hw - 0.15);
      const latOut = side * (hw + 1.55);

      const push = (sp, lat, u, v) => {
        positions.push(sp.pos.x + sp.right.x * lat, 0.035, sp.pos.z + sp.right.z * lat);
        uvArr.push(u, v);
      };
      push(s0, latIn, 0, s0.s / 4.2);
      push(s0, latOut, 1, s0.s / 4.2);
      push(s1, latIn, 0, s1.s / 4.2);
      push(s1, latOut, 1, s1.s / 4.2);
      indices.push(vCount, vCount + 1, vCount + 2, vCount + 1, vCount + 3, vCount + 2);
      vCount += 4;
    }
    if (positions.length > 0) {
      const curbGeo = new THREE.BufferGeometry();
      curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      curbGeo.setIndex(indices);
      curbGeo.computeVertexNormals();
      const curbMat = new THREE.MeshStandardMaterial({
        map: createCurbTexture(THREE),
        roughness: 0.75,
        side: THREE.DoubleSide,
      });
      group.add(new THREE.Mesh(curbGeo, curbMat));
    }
  }

  // 5. White Painted Direction Arrows on the Track Surface
  const arrowGeo = new THREE.PlaneGeometry(4.2, 6.2);
  arrowGeo.rotateX(-Math.PI / 2);
  const arrowMat = new THREE.MeshBasicMaterial({
    map: createArrowTexture(THREE),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let s = 140; s < track.totalLength - 80; s += 190) {
    const sp = track.sampleAtS(s);
    const arr = new THREE.Mesh(arrowGeo, arrowMat);
    arr.position.set(sp.pos.x, 0.045, sp.pos.z);
    // Arrow texture points -Z (up on canvas); rotate to match car forward (+Z when yaw=0 -> +PI)
    arr.rotation.y = sp.yaw + Math.PI;
    group.add(arr);
  }

  // 6. Yellow Start / Finish Gantry & Starting Grid Markings (on main straight)
  const startSp = track.sampleAtS(track.startS);
  const gantry = new THREE.Group();
  gantry.position.set(startSp.pos.x, 0, startSp.pos.z);
  gantry.rotation.y = startSp.yaw;

  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.25 });
  const lp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.8, 1.1), yellowMat);
  lp.position.set(-(hw + 1.2), 4.4, 0);
  const rp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.8, 1.1), yellowMat);
  rp.position.set(hw + 1.2, 4.4, 0);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(track.roadWidth + 3.5, 1.6, 1.1), yellowMat);
  bar.position.set(0, 8.2, 0);
  gantry.add(lp, rp, bar);

  const bannerTex = createSignTexture(THREE, enclosed ? 'START / GOAL  3 LAPS' : 'START / GOAL', '#facc15', '#111827', false);
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(track.roadWidth * 0.75, 1.35),
    new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide }),
  );
  banner.position.set(0, 8.2, 0.58);
  gantry.add(banner);
  const bannerBack = banner.clone();
  bannerBack.position.z = -0.58;
  gantry.add(bannerBack);

  // Checkered line on road
  const chk = new THREE.Mesh(
    new THREE.PlaneGeometry(track.roadWidth - 0.6, 2.2),
    new THREE.MeshBasicMaterial({ map: createCheckeredLineTexture(THREE), side: THREE.DoubleSide }),
  );
  chk.rotation.x = -Math.PI / 2;
  chk.position.set(0, 0.04, 0);
  gantry.add(chk);
  group.add(gantry);

  // Starting grid white boxes behind start line (12 staggered slots)
  const slotMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
  for (let i = 0; i < 12; i++) {
    const g = track.getGridTransform(i);
    const box = new THREE.Group();
    box.position.set(g.x, 0.04, g.z);
    box.rotation.y = g.yaw;
    const front = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.25), slotMat);
    front.rotation.x = -Math.PI / 2;
    front.position.z = 2.4;
    const sl = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 1.8), slotMat);
    sl.rotation.x = -Math.PI / 2;
    sl.position.set(-1.2, 0, 1.6);
    const sr = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 1.8), slotMat);
    sr.rotation.x = -Math.PI / 2;
    sr.position.set(1.2, 0, 1.6);
    box.add(front, sl, sr);
    group.add(box);
  }

  // 7. Pit Garage Building (blue striped roof) + Kids Kart Paddock Area (south side of main straight!)
  const pitApron = new THREE.Mesh(
    new THREE.PlaneGeometry(230, 56),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85, side: THREE.DoubleSide }),
  );
  pitApron.rotation.x = -Math.PI / 2;
  pitApron.position.set(-20, 0.01, 204);
  group.add(pitApron);

  const pitWall = new THREE.Mesh(
    new THREE.BoxGeometry(118, 7.6, 22),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 }),
  );
  pitWall.position.set(42, 3.8, 226);
  group.add(pitWall);

  const pitRoof = new THREE.Mesh(
    new THREE.BoxGeometry(124, 1.2, 26),
    new THREE.MeshStandardMaterial({ map: createPitRoofTexture(THREE), roughness: 0.55, metalness: 0.25 }),
  );
  pitRoof.position.set(42, 8.2, 226);
  group.add(pitRoof);

  // Dark garage shutter bays facing the track (-Z)
  const bayMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
  for (let x = -8; x <= 92; x += 16) {
    const bay = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.2), bayMat);
    bay.position.set(x, 2.6, 214.9);
    bay.rotation.y = Math.PI;
    group.add(bay);
  }

  // "KIDS KART" decorative paddock sign
  const kkSign = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 9),
    new THREE.MeshBasicMaterial({ map: createSignTexture(THREE, enclosed ? 'RACE PIT LANE' : 'FREE PIT AREA', '#ffffff', '#0f172a', false), side: THREE.DoubleSide }),
  );
  kkSign.position.set(-72, 4.6, 226);
  group.add(kkSign);

  // 8. Iconic Blue "A" Corner Marker (placed at the middle-right technical infield curve)
  const markerTex = createSignTexture(THREE, 'A', '#0284c7', '#ffffff', true);
  const markerSign = new THREE.Mesh(
    new THREE.PlaneGeometry(9.5, 9.5),
    new THREE.MeshBasicMaterial({ map: markerTex, transparent: true, side: THREE.DoubleSide }),
  );
  markerSign.position.set(112, 8.5, -24);
  group.add(markerSign);

  const mPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 8.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.4 }),
  );
  mPole.position.set(112, 4.25, -24);
  group.add(mPole);

  // 8.5 Enclosed Circuit Race Outer Barrier Walls along BOTH track edges (`kart_race`)
  if (enclosed) {
    const wallTex = createTrackWallTexture(THREE);
    const trackWallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.62,
      metalness: 0.15,
      side: THREE.DoubleSide,
    });
    const wallCapMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.7,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });
    const wallOuterMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });

    const innerEdge = hw + 0.08;
    const outerEdge = hw + 0.65;
    const wallHeight = 1.25;

    for (const side of [-1, 1]) {
      // Inner racing barrier face (red/white striped)
      const innerGeo = track._buildRibbonGeometry(
        THREE,
        () => ({ lat: side * innerEdge, dy: 0 }),
        () => ({ lat: side * innerEdge, dy: wallHeight }),
        (sp) => sp.s / 9.0,
        null,
        1,
      );
      group.add(new THREE.Mesh(innerGeo, trackWallMat));

      // Top cap ribbon so wall appears thick & solid from cockpit and mirrors
      const capGeo = track._buildRibbonGeometry(
        THREE,
        () => ({ lat: side * innerEdge, dy: wallHeight }),
        () => ({ lat: side * outerEdge, dy: wallHeight }),
        (sp) => sp.s / 9.0,
        null,
        1,
      );
      group.add(new THREE.Mesh(capGeo, wallCapMat));

      // Outer back face
      const outerGeo = track._buildRibbonGeometry(
        THREE,
        () => ({ lat: side * outerEdge, dy: 0 }),
        () => ({ lat: side * outerEdge, dy: wallHeight }),
        (sp) => sp.s / 9.0,
        null,
        1,
      );
      group.add(new THREE.Mesh(outerGeo, wallOuterMat));
    }

    // Tire barrier stacks outside fast corners for authentic circuit race atmosphere
    const tireTransforms = [];
    for (let i = 0; i < track.samples.length - 1; i += 4) {
      const sp = track.samples[i];
      if (Math.abs(sp.curvature) < 0.014) continue;
      const outSide = sp.curvature > 0 ? 1 : -1;
      const lat = outSide * (hw + 1.35);
      tireTransforms.push({
        x: sp.pos.x + sp.right.x * lat,
        z: sp.pos.z + sp.right.z * lat,
        yaw: sp.yaw,
        isRed: ((i / 4) | 0) % 2 === 0,
      });
    }
    if (tireTransforms.length > 0) {
      const tireGeo = new THREE.BoxGeometry(1.15, 1.35, 3.1);
      const redTireInst = new THREE.InstancedMesh(
        tireGeo,
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.85 }),
        tireTransforms.filter((t) => t.isRed).length,
      );
      const whiteTireInst = new THREE.InstancedMesh(
        tireGeo,
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }),
        tireTransforms.filter((t) => !t.isRed).length,
      );
      let ri = 0;
      let wi = 0;
      for (const t of tireTransforms) {
        dummy.position.set(t.x, 0.68, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        if (t.isRed) redTireInst.setMatrixAt(ri++, dummy.matrix);
        else whiteTireInst.setMatrixAt(wi++, dummy.matrix);
      }
      group.add(redTireInst, whiteTireInst);
    }
  }

  // 9. Outer Boundary Wall & Red/White Tire Barrier Stacks (marks the huge 1010m x 650m perimeter!)
  const wallH = 3.2;
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
  const topStripeMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.6 });
  const addBoundaryWall = (x, z, w, d) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
    wall.position.set(x, wallH * 0.5, z);
    group.add(wall);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, d), topStripeMat);
    stripe.position.set(x, wallH + 0.27, z);
    group.add(stripe);
  };
  const bwX = bounds.maxX - bounds.minX + 8;
  const bwZ = bounds.maxZ - bounds.minZ + 8;
  const midX = (bounds.minX + bounds.maxX) * 0.5;
  const midZ = (bounds.minZ + bounds.maxZ) * 0.5;
  addBoundaryWall(midX, bounds.minZ - 3, bwX, 2.8);
  addBoundaryWall(midX, bounds.maxZ + 3, bwX, 2.8);
  addBoundaryWall(bounds.minX - 3, midZ, 2.8, bwZ);
  addBoundaryWall(bounds.maxX + 3, midZ, 2.8, bwZ);

  // Perimeter light poles & distant low-poly trees OUTSIDE the outer boundary wall
  const rand = mulberry32(314159);
  const treeCount = 72;
  const tTrunkGeo = new THREE.CylinderGeometry(0.6, 0.9, 6.5, 5);
  tTrunkGeo.translate(0, 3.25, 0);
  const tCanopyGeo = new THREE.ConeGeometry(5.5, 16, 6);
  tCanopyGeo.translate(0, 11.5, 0);
  const trunkInst = new THREE.InstancedMesh(tTrunkGeo, new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 1.0 }), treeCount);
  const canopyInst = new THREE.InstancedMesh(tCanopyGeo, new THREE.MeshStandardMaterial({ color: 0x2d7444, roughness: 0.95, flatShading: true }), treeCount);

  for (let i = 0; i < treeCount; i++) {
    const side = i % 4;
    let tx = 0;
    let tz = 0;
    if (side === 0) { tx = -540 + rand() * 1080; tz = -355 - rand() * 48; }
    else if (side === 1) { tx = -540 + rand() * 1080; tz = 355 + rand() * 48; }
    else if (side === 2) { tx = -540 - rand() * 48; tz = -350 + rand() * 700; }
    else { tx = 540 + rand() * 48; tz = -350 + rand() * 700; }
    const sc = 0.8 + rand() * 0.7;
    dummy.position.set(tx, 0, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    canopyInst.setMatrixAt(i, dummy.matrix);
  }
  group.add(trunkInst, canopyInst);

  // Bright daytime puffy clouds high above
  const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.76, fog: false });
  const cloudCount = 24;
  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
  for (let i = 0; i < cloudCount; i++) {
    dummy.position.set(-700 + rand() * 1400, 145 + rand() * 55, -520 + rand() * 1040);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(60 + rand() * 80, 10 + rand() * 8, 30 + rand() * 35);
    dummy.updateMatrix();
    cloudInst.setMatrixAt(i, dummy.matrix);
  }
  group.add(cloudInst);

  return {
    group,
    minimapPoints: track.getMinimapPoints(4),
  };
}
