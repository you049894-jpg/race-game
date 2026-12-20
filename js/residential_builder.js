/**
 * TOUGE RUSH - Realistic Japanese Residential Avenue Builder (6-lane: 3+3).
 * Supports BOTH Night Residential (`residential`) and Daytime City Turns (`day_city`):
 *   - Real 4-way cross-street intersections (with 14m cross-roads, stop bars, zebra crosswalks, traffic signals)
 *   - Sharp 90-degree intersection turn visual cues (chevron barrier boards & overhead blue turn signs)
 *   - Procedural Diffuse + Emissive building textures (lit at night, crisp reflective windows by day)
 *   - Daytime clouds, sunlit asphalt/concrete, brighter foliage; Night glowing windows & streetlamps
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

function createSixLaneAsphaltTexture(THREE, isDay) {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(20261219);

  ctx.fillStyle = isDay ? '#464e5c' : '#303642';
  ctx.fillRect(0, 0, w, h);

  const base = isDay ? 58 : 38;
  for (let i = 0; i < 12000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const v = base + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const laneNorms = [-8.9, -5.5, -2.1, 2.1, 5.5, 8.9].map((lat) => (lat + 11.0) / 22.0);
  for (const ln of laneNorms) {
    const cx = ln * w;
    const grad = ctx.createLinearGradient(cx - 46, 0, cx + 46, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.28, isDay ? 'rgba(20,24,32,0.18)' : 'rgba(10,12,18,0.28)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.04)');
    grad.addColorStop(0.72, isDay ? 'rgba(20,24,32,0.18)' : 'rgba(10,12,18,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 46, 0, 92, h);
  }

  ctx.fillStyle = 'rgba(18,22,28,0.45)';
  ctx.fillRect(0, 0, 22, h);
  ctx.fillRect(w - 22, 0, 22, h);

  // Solid outer shoulder white lines
  ctx.fillStyle = 'rgba(240,244,250,0.95)';
  ctx.fillRect(22, 0, 12, h);
  ctx.fillRect(w - 34, 0, 12, h);

  // Dashed white lane dividers separating the 3 outbound lanes & 3 oncoming lanes
  const drawDashedLine = (lat) => {
    const x = ((lat + 11.0) / 22.0) * w - 5;
    ctx.fillStyle = 'rgba(238,242,248,0.92)';
    ctx.fillRect(x, 28, 10, 188);
    ctx.fillRect(x, 284, 10, 188);
  };
  drawDashedLine(-7.2);
  drawDashedLine(-3.8);
  drawDashedLine(3.8);
  drawDashedLine(7.2);

  // Center median double amber lines
  const midX = w * 0.5;
  ctx.fillStyle = 'rgba(26,30,38,0.52)';
  ctx.fillRect(midX - 24, 0, 48, h);
  ctx.fillStyle = 'rgba(245,176,36,0.96)';
  ctx.fillRect(midX - 22, 0, 10, h);
  ctx.fillRect(midX + 12, 0, 10, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrossStreetTexture(THREE, isDay) {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = isDay ? '#474f5d' : '#303642';
  ctx.fillRect(0, 0, w, h);

  // Outer white curb lines
  ctx.fillStyle = 'rgba(238,242,248,0.92)';
  ctx.fillRect(0, 10, w, 8);
  ctx.fillRect(0, h - 18, w, 8);

  // Amber center divider on left & right arms (stop before main intersection box)
  ctx.fillStyle = 'rgba(245,176,36,0.92)';
  ctx.fillRect(0, h * 0.5 - 4, 410, 8);
  ctx.fillRect(w - 410, h * 0.5 - 4, 410, 8);

  // White stop bars on left & right cross approaches
  ctx.fillStyle = 'rgba(245,248,252,0.95)';
  ctx.fillRect(408, h * 0.5 + 8, 12, h * 0.5 - 24);
  ctx.fillRect(w - 420, 18, 12, h * 0.5 - 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSidewalkTexture(THREE, isDay) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = isDay ? '#8e98a6' : '#474f5e';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = isDay ? 'rgba(60,68,80,0.32)' : 'rgba(20,24,32,0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  // Yellow tactile paving strip
  ctx.fillStyle = isDay ? 'rgba(234,179,8,0.85)' : 'rgba(214,172,42,0.62)';
  ctx.fillRect(16, 0, 14, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrosswalkTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(240,244,250,0.92)';
  for (let x = 18; x < 494; x += 36) {
    if (x > 240 && x < 268) continue;
    ctx.fillRect(x, 10, 20, 108);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronTexture(THREE) {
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

function createHouseFacadePair(THREE, seed, wallColor, trimColor, accentBand, isDay) {
  const rand = mulberry32(seed);
  const w = 256;
  const h = 256;
  const dCanvas = document.createElement('canvas');
  dCanvas.width = w;
  dCanvas.height = h;
  const dCtx = dCanvas.getContext('2d');

  const eCanvas = document.createElement('canvas');
  eCanvas.width = w;
  eCanvas.height = h;
  const eCtx = eCanvas.getContext('2d');

  dCtx.fillStyle = wallColor;
  dCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  dCtx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < h; y += 16) dCtx.fillRect(0, y, w, 2);

  dCtx.fillStyle = isDay ? '#6b7280' : '#383d46';
  dCtx.fillRect(0, h - 22, w, 22);

  dCtx.fillStyle = accentBand;
  dCtx.fillRect(0, 126, w, 8);

  const drawWin = (wx, wy, ww, wh, litProb) => {
    dCtx.fillStyle = '#252a34';
    dCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
    if (isDay) {
      const grad = dCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      grad.addColorStop(0, '#5a8ab8');
      grad.addColorStop(0.5, '#3b5c7d');
      grad.addColorStop(1, '#263a52');
      dCtx.fillStyle = grad;
      dCtx.fillRect(wx, wy, ww, wh);
      // Light sky reflection stripe
      dCtx.fillStyle = 'rgba(220,240,255,0.28)';
      dCtx.fillRect(wx + 4, wy + 4, ww * 0.36, wh - 8);
    } else if (rand() < litProb) {
      const warm = rand() > 0.3;
      dCtx.fillStyle = warm ? '#ffda96' : '#cfe6ff';
      eCtx.fillStyle = warm ? '#ffca6e' : '#b7daff';
      dCtx.fillRect(wx, wy, ww, wh);
      eCtx.fillRect(wx, wy, ww, wh);
      dCtx.fillStyle = 'rgba(80,68,54,0.38)';
      eCtx.fillStyle = 'rgba(0,0,0,0.48)';
      dCtx.fillRect(wx, wy, ww * 0.22, wh);
      dCtx.fillRect(wx + ww * 0.78, wy, ww * 0.22, wh);
      eCtx.fillRect(wx, wy, ww * 0.22, wh);
      eCtx.fillRect(wx + ww * 0.78, wy, ww * 0.22, wh);
    } else {
      dCtx.fillStyle = '#182233';
      dCtx.fillRect(wx, wy, ww, wh);
    }
    dCtx.fillStyle = trimColor;
    dCtx.fillRect(wx + ww * 0.48, wy, 3, wh);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(wx + ww * 0.48, wy, 3, wh);
  };

  drawWin(28, 38, 62, 56, 0.55);
  drawWin(136, 38, 86, 58, 0.72);
  dCtx.fillStyle = isDay ? 'rgba(42,48,58,0.68)' : 'rgba(20,24,30,0.75)';
  dCtx.fillRect(124, 96, 114, 30);
  dCtx.fillStyle = '#6b7280';
  for (let rx = 128; rx < 236; rx += 12) dCtx.fillRect(rx, 96, 3, 28);

  dCtx.fillStyle = '#5c3c28';
  dCtx.fillRect(34, 158, 42, 76);
  if (!isDay) {
    dCtx.fillStyle = '#ffd594';
    dCtx.fillRect(82, 174, 8, 12);
    eCtx.fillStyle = '#ffc56b';
    eCtx.fillRect(80, 172, 12, 16);
  }
  drawWin(128, 156, 94, 58, 0.78);

  const map = new THREE.CanvasTexture(dCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function createApartmentFacadePair(THREE, seed, wallColor, floors, cols, isDay) {
  const rand = mulberry32(seed);
  const w = 512;
  const h = 512;
  const dCanvas = document.createElement('canvas');
  dCanvas.width = w;
  dCanvas.height = h;
  const dCtx = dCanvas.getContext('2d');

  const eCanvas = document.createElement('canvas');
  eCanvas.width = w;
  eCanvas.height = h;
  const eCtx = eCanvas.getContext('2d');

  dCtx.fillStyle = wallColor;
  dCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  dCtx.fillStyle = 'rgba(0,0,0,0.09)';
  for (let y = 0; y < h; y += 16) dCtx.fillRect(0, y, w, 1);
  for (let x = 0; x < w; x += 24) dCtx.fillRect(x, 0, 1, h);

  const floorH = Math.floor((h - 76) / floors);
  const colW = Math.floor((w - 40) / cols);

  for (let f = 0; f < floors; f++) {
    const fy = 18 + f * floorH;
    dCtx.fillStyle = 'rgba(20,24,32,0.34)';
    dCtx.fillRect(0, fy + floorH - 22, w, 22);
    dCtx.fillStyle = 'rgba(240,244,250,0.28)';
    dCtx.fillRect(0, fy + floorH - 24, w, 3);

    for (let c = 0; c < cols; c++) {
      const wx = 26 + c * colW;
      const wy = fy + 10;
      const ww = colW - 24;
      const wh = floorH - 36;
      dCtx.fillStyle = '#1b2230';
      dCtx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      if (isDay) {
        dCtx.fillStyle = rand() < 0.5 ? '#4e779e' : '#3a5875';
        dCtx.fillRect(wx, wy, ww, wh);
        dCtx.fillStyle = 'rgba(220,240,255,0.22)';
        dCtx.fillRect(wx + 4, wy + 4, ww * 0.3, wh - 8);
      } else if (rand() < 0.44) {
        const warm = rand() > 0.35;
        dCtx.fillStyle = warm ? '#ffdc9e' : '#c9e6ff';
        eCtx.fillStyle = warm ? '#ffc96e' : '#a8d6ff';
        dCtx.fillRect(wx, wy, ww, wh);
        eCtx.fillRect(wx, wy, ww, wh);
        dCtx.fillStyle = 'rgba(55,48,42,0.34)';
        eCtx.fillStyle = 'rgba(0,0,0,0.45)';
        dCtx.fillRect(wx + ww * 0.48, wy, 4, wh);
        eCtx.fillRect(wx + ww * 0.48, wy, 4, wh);
      } else {
        dCtx.fillStyle = '#141d2c';
        dCtx.fillRect(wx, wy, ww, wh);
      }
      dCtx.fillStyle = isDay ? 'rgba(60,72,88,0.72)' : 'rgba(42,48,58,0.82)';
      dCtx.fillRect(wx - 6, fy + floorH - 20, ww + 12, 18);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(wx - 6, fy + floorH - 20, ww + 12, 16);
    }
  }

  dCtx.fillStyle = isDay ? '#4b5563' : '#2c3340';
  dCtx.fillRect(0, h - 58, w, 58);
  dCtx.fillStyle = isDay ? '#9ec2de' : '#fff0cc';
  dCtx.fillRect(w * 0.36, h - 46, w * 0.28, 38);
  if (!isDay) {
    eCtx.fillStyle = '#ffdfb0';
    eCtx.fillRect(w * 0.36, h - 46, w * 0.28, 38);
  }

  const map = new THREE.CanvasTexture(dCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function createShopFacadePair(THREE, style, isDay) {
  const w = 512;
  const h = 256;
  const dCanvas = document.createElement('canvas');
  dCanvas.width = w;
  dCanvas.height = h;
  const dCtx = dCanvas.getContext('2d');

  const eCanvas = document.createElement('canvas');
  eCanvas.width = w;
  eCanvas.height = h;
  const eCtx = eCanvas.getContext('2d');

  dCtx.fillStyle = '#e5e7eb';
  dCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  if (style === 'konbini') {
    dCtx.fillStyle = '#ffffff';
    dCtx.fillRect(0, 12, w, 62);
    dCtx.fillStyle = '#16a34a';
    dCtx.fillRect(0, 22, w, 16);
    dCtx.fillStyle = '#ea580c';
    dCtx.fillRect(0, 50, w, 14);
    dCtx.fillStyle = isDay ? '#9ad0f0' : '#e8f5ff';
    dCtx.fillRect(16, 92, w - 32, 134);
    if (!isDay) {
      eCtx.fillStyle = '#f8fafc';
      eCtx.fillRect(0, 16, w, 54);
      eCtx.fillStyle = '#22c55e';
      eCtx.fillRect(0, 22, w, 16);
      eCtx.fillStyle = '#f97316';
      eCtx.fillRect(0, 50, w, 14);
      eCtx.fillStyle = '#d9f2ff';
      eCtx.fillRect(16, 92, w - 32, 134);
    }
    dCtx.fillStyle = 'rgba(36,48,68,0.45)';
    eCtx.fillStyle = 'rgba(0,0,0,0.6)';
    for (let sx = 46; sx < w - 60; sx += 92) {
      dCtx.fillRect(sx, 148, 56, 76);
      eCtx.fillRect(sx, 148, 56, 76);
    }
    dCtx.fillStyle = '#374151';
    eCtx.fillStyle = '#000000';
    for (let fx = 16; fx <= w - 16; fx += 96) {
      dCtx.fillRect(fx, 90, 6, 138);
      eCtx.fillRect(fx, 90, 6, 138);
    }
  } else {
    dCtx.fillStyle = '#3b2f28';
    dCtx.fillRect(0, 0, w, h);
    dCtx.fillStyle = '#b91c1c';
    dCtx.fillRect(12, 16, w - 24, 58);
    dCtx.font = 'bold 34px system-ui, sans-serif';
    dCtx.fillStyle = '#fff7d6';
    dCtx.textAlign = 'center';
    dCtx.textBaseline = 'middle';
    dCtx.fillText('深夜食堂 • ラーメン', w / 2, 46);
    dCtx.fillStyle = isDay ? '#6d5e4d' : '#ffd594';
    dCtx.fillRect(24, 102, w - 48, 126);
    if (!isDay) {
      eCtx.fillStyle = '#ef4444';
      eCtx.fillRect(16, 20, w - 32, 50);
      eCtx.font = 'bold 34px system-ui, sans-serif';
      eCtx.fillStyle = '#ffe599';
      eCtx.textAlign = 'center';
      eCtx.textBaseline = 'middle';
      eCtx.fillText('深夜食堂 • ラーメン', w / 2, 46);
      eCtx.fillStyle = '#ffc56b';
      eCtx.fillRect(24, 102, w - 48, 126);
    }
    dCtx.fillStyle = '#3b2416';
    eCtx.fillStyle = 'rgba(0,0,0,0.85)';
    for (let sx = 24; sx < w - 24; sx += 34) {
      dCtx.fillRect(sx, 102, 5, 126);
      eCtx.fillRect(sx, 102, 5, 126);
    }
  }

  const map = new THREE.CanvasTexture(dCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function createBlueHighwaySignTexture(THREE, line1, line2, arrow = 'up') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0f4c9c';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);

  ctx.fillStyle = '#f8fafc';
  ctx.save();
  ctx.translate(88, 96);
  if (arrow === 'right') ctx.rotate(Math.PI / 2);
  else if (arrow === 'left') ctx.rotate(-Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(0, -60);
  ctx.lineTo(34, -20);
  ctx.lineTo(13, -20);
  ctx.lineTo(13, 56);
  ctx.lineTo(-13, 56);
  ctx.lineTo(-13, -20);
  ctx.lineTo(-34, -20);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(line1, 152, 74);
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillStyle = '#dbeafe';
  ctx.fillText(line2, 152, 130);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(THREE, title, accent, checkered = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0e1422';
  ctx.fillRect(0, 0, 512, 128);
  if (checkered) {
    const sz = 24;
    for (let x = 0; x < 512; x += sz) {
      for (let r = 0; r < 2; r++) {
        ctx.fillStyle = (x / sz + r) % 2 === 0 ? '#f4f4f6' : '#111318';
        ctx.fillRect(x, r * 20, sz, 20);
        ctx.fillRect(x, 128 - (r + 1) * 20, sz, 20);
      }
    }
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 512, 14);
    ctx.fillRect(0, 114, 512, 14);
  }
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accent;
  ctx.fillText(title, 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowTexture(THREE, colorHex) {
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
  return new THREE.CanvasTexture(canvas);
}

function createGableRoofGeometry(THREE) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.54, 0);
  shape.lineTo(0.54, 0);
  shape.lineTo(0, 1);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.06, bevelEnabled: false });
  geo.translate(0, 0, -0.53);
  return geo;
}

export function buildResidentialScene(THREE, track) {
  const group = new THREE.Group();
  const isDay = Boolean(track.isDaytime);
  const rand = mulberry32(isDay ? 992244 : 773311);
  const hw = track.halfWidth; // 11.0m
  const dummy = new THREE.Object3D();

  // 1. 6-Lane Urban Asphalt Road
  const asphaltTex = createSixLaneAsphaltTexture(THREE, isDay);
  const roadGeo = track._buildRibbonGeometry(
    THREE,
    () => ({ lat: -hw, dy: 0 }),
    () => ({ lat: hw, dy: 0 }),
    (sp) => sp.s / 18.0,
    null,
    1,
  );
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: isDay ? 0.85 : 0.78,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(roadGeo, roadMat));

  // Centerline cat's-eye reflectors
  const studPositions = [];
  for (let i = 4; i < track.samples.length - 4; i += 8) {
    studPositions.push(track.samples[i]);
  }
  const studGeo = new THREE.BoxGeometry(0.18, 0.08, 0.22);
  const studMat = new THREE.MeshBasicMaterial({ color: 0xffc84a });
  const studInst = new THREE.InstancedMesh(studGeo, studMat, studPositions.length);
  studPositions.forEach((sp, idx) => {
    dummy.position.set(sp.pos.x, sp.pos.y + 0.05, sp.pos.z);
    dummy.rotation.set(0, sp.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    studInst.setMatrixAt(idx, dummy.matrix);
  });
  group.add(studInst);

  // 2. Sidewalks, Curbs & Ground Base
  const swTex = createSidewalkTexture(THREE, isDay);
  const swMat = new THREE.MeshStandardMaterial({
    map: swTex,
    roughness: 0.92,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(track._buildRibbonGeometry(
    THREE,
    () => ({ lat: -(hw + 4.2), dy: 0.20 }),
    () => ({ lat: -hw, dy: 0.20 }),
    (sp) => sp.s / 10.0,
    null,
    2,
  ), swMat));
  group.add(new THREE.Mesh(track._buildRibbonGeometry(
    THREE,
    () => ({ lat: hw, dy: 0.20 }),
    () => ({ lat: hw + 4.2, dy: 0.20 }),
    (sp) => sp.s / 10.0,
    null,
    2,
  ), swMat));

  const curbMat = new THREE.MeshStandardMaterial({ color: isDay ? 0x9ca3af : 0x6b7280, roughness: 0.85 });
  const buildCurb = (side) => track._buildRibbonGeometry(
    THREE,
    () => ({ lat: side * (hw + 0.02), dy: 0.0 }),
    () => ({ lat: side * (hw + 0.02), dy: 0.20 }),
    (sp) => sp.s / 8.0,
    null,
    2,
  );
  group.add(new THREE.Mesh(buildCurb(-1), curbMat));
  group.add(new THREE.Mesh(buildCurb(1), curbMat));

  const groundMat = new THREE.MeshStandardMaterial({
    color: isDay ? 0x4f5f4d : 0x1a202c,
    roughness: 1.0,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(track._buildRibbonGeometry(
    THREE,
    () => ({ lat: -(hw + 120), dy: 0.14 }),
    () => ({ lat: -(hw + 4.1), dy: 0.16 }),
    (sp) => sp.s / 24.0,
    null,
    4,
  ), groundMat));
  group.add(new THREE.Mesh(track._buildRibbonGeometry(
    THREE,
    () => ({ lat: hw + 4.1, dy: 0.16 }),
    () => ({ lat: hw + 120, dy: 0.14 }),
    (sp) => sp.s / 24.0,
    null,
    4,
  ), groundMat));

  // 3. Real 4-Way Intersections (Cross-Streets + Zebra Crosswalks + Traffic Signals)
  const intersections = track.intersections || [];
  const crossTex = createCrossStreetTexture(THREE, isDay);
  const crossGeo = new THREE.PlaneGeometry(156, 14);
  crossGeo.rotateX(-Math.PI / 2);
  const crossMat = new THREE.MeshStandardMaterial({
    map: crossTex,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });

  const cwTex = createCrosswalkTexture(THREE);
  const cwGeo = new THREE.PlaneGeometry(track.roadWidth - 0.6, 4.6);
  const cwMat = new THREE.MeshBasicMaterial({
    map: cwTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sigPoleGeo = new THREE.CylinderGeometry(0.14, 0.18, 6.4, 6);
  sigPoleGeo.translate(0, 3.2, 0);
  const sigMetalMat = new THREE.MeshStandardMaterial({ color: 0x9aa3af, metalness: 0.65, roughness: 0.42 });
  const sigBoxMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.6 });
  const greenLampMat = new THREE.MeshBasicMaterial({ color: 0x22f59a });
  const redLampMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
  const greenGlowTex = createGlowTexture(THREE, '#22f59a');
  const greenGlowMat = new THREE.SpriteMaterial({
    map: greenGlowTex,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (const ixData of intersections) {
    const ix = new THREE.Group();
    ix.position.set(ixData.pos.x, ixData.pos.y, ixData.pos.z);
    ix.rotation.y = ixData.yaw;

    // 14m-wide intersecting cross street spanning both left & right neighborhoods
    const crossMesh = new THREE.Mesh(crossGeo, crossMat);
    crossMesh.position.y = 0.025;
    ix.add(crossMesh);

    // Zebra crosswalks on both main-road approaches
    for (const zOff of [-9.5, 9.5]) {
      const cwMesh = new THREE.Mesh(cwGeo, cwMat);
      cwMesh.rotation.x = -Math.PI / 2;
      cwMesh.position.set(0, 0.045, zOff);
      ix.add(cwMesh);
    }

    // Overhead traffic signals
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(sigPoleGeo, sigMetalMat);
      pole.position.set(side * (hw + 1.0), 0, 8.2);
      ix.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.18, 0.18), sigMetalMat);
      arm.position.set(side * (hw - 2.5), 5.9, 8.2);
      ix.add(arm);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 0.34), sigBoxMat);
      housing.position.set(side * (hw - 5.2), 5.75, 8.2);
      ix.add(housing);

      const lamp = new THREE.Mesh(
        new THREE.CircleGeometry(0.16, 10),
        side === -1 ? greenLampMat : redLampMat,
      );
      lamp.position.set(side * (hw - 5.2) + (side === -1 ? -0.35 : 0.35), 5.75, 8.01);
      lamp.rotation.y = Math.PI;
      ix.add(lamp);

      if (!isDay && side === -1) {
        const gSprite = new THREE.Sprite(greenGlowMat);
        gSprite.position.set(side * (hw - 5.2) - 0.35, 5.75, 7.95);
        gSprite.scale.set(2.4, 2.4, 1);
        ix.add(gSprite);
      }
    }
    group.add(ix);
  }

  // Helper: clear of 4-way cross streets
  const isClearOfIntersection = (s) => intersections.every((ix) => Math.abs(s - ix.s) > 24);

  // 4. 90° Turn Intersections Visuals (day_city): straight road stub + chevrons + blue turn signs
  const turnCorners = track.turnCorners || [];
  if (turnCorners.length > 0) {
    const chevTex = createChevronTexture(THREE);
    const chevGeo = new THREE.PlaneGeometry(1.8, 1.15);
    const chevMat = new THREE.MeshBasicMaterial({ map: chevTex, side: THREE.DoubleSide });
    const chevItems = [];

    for (const corner of turnCorners) {
      // Overhead blue turn direction sign ~65m before corner
      const signSp = track.sampleAtS(Math.max(track.startS + 20, corner.s - 65));
      const sg = new THREE.Group();
      sg.position.set(signSp.pos.x, signSp.pos.y, signSp.pos.z);
      sg.rotation.y = signSp.yaw;
      const pGeo = new THREE.CylinderGeometry(0.24, 0.28, 7.6, 8);
      const lp = new THREE.Mesh(pGeo, sigMetalMat);
      lp.position.set(-(hw + 1.0), 3.8, 0);
      const rp = new THREE.Mesh(pGeo, sigMetalMat);
      rp.position.set(hw + 1.0, 3.8, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(track.roadWidth + 2.4, 0.42, 0.42), sigMetalMat);
      beam.position.set(0, 7.4, 0);
      const label = corner.turnDir === 'right' ? '交差点 右折 →' : '← 交差点 左折';
      const sTex = createBlueHighwaySignTexture(THREE, label, '減速してカーブへ進入', corner.turnDir);
      const sMesh = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.6, 0.22), new THREE.MeshBasicMaterial({ map: sTex }));
      sMesh.position.set(-4.8, 6.7, 0.24);
      sg.add(lp, rp, beam, sMesh);
      group.add(sg);

      // Intersecting asphalt stub extending outward along incoming direction so corner looks like a real intersection
      const stubSp = track.sampleAtS(Math.max(0, corner.s - 18));
      const stub = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 38),
        new THREE.MeshStandardMaterial({ color: isDay ? 0x464e5c : 0x303642, roughness: 0.9, side: THREE.DoubleSide }),
      );
      stub.rotation.x = -Math.PI / 2;
      stub.rotation.z = -stubSp.yaw;
      stub.position.set(
        stubSp.pos.x + stubSp.flatTangent.x * 24,
        stubSp.pos.y + 0.015,
        stubSp.pos.z + stubSp.flatTangent.z * 24,
      );
      group.add(stub);

      // Queue bright yellow-black chevron barrier boards along the outside of the corner
      for (let dS = -22; dS <= 22; dS += 7) {
        const csp = track.sampleAtS(Math.max(0, Math.min(track.totalLength, corner.s + dS)));
        const outSide = corner.turnDir === 'left' ? 1 : -1;
        chevItems.push({
          x: csp.pos.x + csp.right.x * outSide * (hw + 1.15),
          y: csp.pos.y + 1.55,
          z: csp.pos.z + csp.right.z * outSide * (hw + 1.15),
          yaw: Math.atan2(-csp.flatTangent.x, -csp.flatTangent.z),
          flipX: corner.turnDir === 'right' ? -1 : 1,
        });
      }
    }

    if (chevItems.length > 0) {
      const cInst = new THREE.InstancedMesh(chevGeo, chevMat, chevItems.length);
      chevItems.forEach((c, idx) => {
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, c.yaw, 0);
        dummy.scale.set(c.flipX, 1, 1);
        dummy.updateMatrix();
        cInst.setMatrixAt(idx, dummy.matrix);
      });
      group.add(cInst);
    }
  }

  // 5. Pedestrian Guardpipes along sidewalk curb edge
  const railSegs = [];
  for (let i = 4; i < track.samples.length - 4; i += 4) {
    const sp = track.samples[i];
    if (!isClearOfIntersection(sp.s)) continue;
    for (const side of [-1, 1]) {
      railSegs.push({
        x: sp.pos.x + sp.right.x * side * (hw + 0.55),
        y: sp.pos.y + 0.62,
        z: sp.pos.z + sp.right.z * side * (hw + 0.55),
        yaw: sp.yaw,
      });
    }
  }
  const gpGeo = new THREE.BoxGeometry(0.09, 0.72, 4.6);
  const gpMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.45, metalness: 0.45 });
  const gpInst = new THREE.InstancedMesh(gpGeo, gpMat, railSegs.length);
  railSegs.forEach((r, idx) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0, r.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    gpInst.setMatrixAt(idx, dummy.matrix);
  });
  group.add(gpInst);

  // 6. Realistic Japanese Buildings (Batched by Variant into InstancedMeshes)
  const housePairA = createHouseFacadePair(THREE, 101, '#ded7cb', '#3f3d3a', '#8c8072', isDay);
  const housePairB = createHouseFacadePair(THREE, 202, '#a7b2c0', '#2d333d', '#546072', isDay);
  const aptPairA = createApartmentFacadePair(THREE, 303, '#ccbca8', 5, 4, isDay);
  const aptPairB = createApartmentFacadePair(THREE, 404, '#959fad', 6, 4, isDay);
  const konbiniPair = createShopFacadePair(THREE, 'konbini', isDay);
  const ramenPair = createShopFacadePair(THREE, 'ramen', isDay);

  const makeBuildingMat = (pair, eInt) => new THREE.MeshStandardMaterial({
    map: pair.map,
    emissive: 0xffffff,
    emissiveMap: pair.emissiveMap,
    emissiveIntensity: isDay ? 0 : eInt,
    roughness: 0.78,
    metalness: isDay ? 0.12 : 0.08,
  });

  const matHouseA = makeBuildingMat(housePairA, 1.05);
  const matHouseB = makeBuildingMat(housePairB, 1.05);
  const matAptA = makeBuildingMat(aptPairA, 1.15);
  const matAptB = makeBuildingMat(aptPairB, 1.15);
  const matKonbini = makeBuildingMat(konbiniPair, 1.45);
  const matRamen = makeBuildingMat(ramenPair, 1.40);

  const roofMat = new THREE.MeshStandardMaterial({ color: isDay ? 0x3b4452 : 0x262c38, roughness: 0.88, metalness: 0.15 });
  const wallFenceMat = new THREE.MeshStandardMaterial({ color: isDay ? 0x9ca3af : 0x6b7280, roughness: 0.95 });
  const waterTankMat = new THREE.MeshStandardMaterial({ color: 0x8b95a5, roughness: 0.5, metalness: 0.3 });

  const batches = { houseA: [], houseB: [], aptA: [], aptB: [], konbini: [], ramen: [] };
  const fences = [];
  const roofs = [];
  const rooftops = [];
  const vending = [];

  for (let s = 24; s < track.totalLength - 28; s += 19) {
    if (!isClearOfIntersection(s)) continue;
    const sp = track.sampleAtS(s);
    for (const side of [-1, 1]) {
      // Skip buildings on the tight inside of sharp 90° intersection turns so sidewalks never clip
      if (Math.abs(sp.curvature) > 0.012 && ((sp.curvature > 0 && side === -1) || (sp.curvature < 0 && side === 1))) {
        continue;
      }
      const faceYaw = side === -1 ? sp.yaw + Math.PI * 0.5 : sp.yaw - Math.PI * 0.5;
      const roll = rand();

      let key = 'houseA';
      let bw = 8.8 + rand() * 3.2;
      let bh = 6.2 + rand() * 1.4;
      let bd = 8.0 + rand() * 2.2;

      if (roll < 0.08) {
        key = 'konbini';
        bw = 13.5;
        bh = 4.5;
        bd = 9.0;
      } else if (roll < 0.15) {
        key = 'ramen';
        bw = 10.5;
        bh = 4.8;
        bd = 8.2;
      } else if (roll < 0.34) {
        key = 'aptA';
        bw = 13.8 + rand() * 3.2;
        bh = 13.5 + rand() * 7.5;
        bd = 10.2 + rand() * 2.5;
      } else if (roll < 0.50) {
        key = 'aptB';
        bw = 13.0 + rand() * 3.5;
        bh = 16.0 + rand() * 9.5;
        bd = 10.4 + rand() * 2.5;
      } else if (roll < 0.76) {
        key = 'houseA';
      } else {
        key = 'houseB';
      }

      const dist = hw + 4.8 + bd * 0.5 + (key === 'konbini' ? 3.2 : 1.0 + rand() * 2.0);
      const bx = sp.pos.x + sp.right.x * side * dist;
      const bz = sp.pos.z + sp.right.z * side * dist;
      const by = sp.pos.y + 0.16;

      batches[key].push({ x: bx, y: by, z: bz, bw, bh, bd, yaw: faceYaw });

      if (key === 'houseA' || key === 'houseB') {
        roofs.push({ x: bx, y: by + bh, z: bz, bw, rh: 2.1 + rand() * 0.6, bd, yaw: faceYaw });
        fences.push({
          x: sp.pos.x + sp.right.x * side * (hw + 4.65),
          y: by + 0.75,
          z: sp.pos.z + sp.right.z * side * (hw + 4.65),
          w: bw * 0.92,
          yaw: faceYaw,
        });
      } else if (key === 'aptA' || key === 'aptB') {
        rooftops.push({ x: bx, y: by + bh + 1.1, z: bz, w: 3.4, h: 2.2, d: 3.0, yaw: faceYaw });
      }

      if (key === 'konbini' || key === 'ramen' || (key.startsWith('apt') && rand() < 0.4)) {
        vending.push({
          x: sp.pos.x + sp.right.x * side * (hw + 4.45),
          y: sp.pos.y + 1.08,
          z: sp.pos.z + sp.right.z * side * (hw + 4.45),
          yaw: faceYaw,
        });
      }

      // Second back-row building for depth
      if (Math.abs(sp.curvature) < 0.01 && rand() < 0.68) {
        const backKey = rand() < 0.35 ? 'aptB' : (rand() < 0.5 ? 'houseA' : 'houseB');
        const bbw = backKey === 'aptB' ? 14.5 : 9.4 + rand() * 2.6;
        const bbh = backKey === 'aptB' ? 15 + rand() * 11 : 6.4 + rand() * 1.6;
        const bbd = backKey === 'aptB' ? 11 : 8.5;
        const bDist = hw + 26 + rand() * 14;
        const bbx = sp.pos.x + sp.right.x * side * bDist;
        const bbz = sp.pos.z + sp.right.z * side * bDist;
        batches[backKey].push({ x: bbx, y: by, z: bbz, bw: bbw, bh: bbh, bd: bbd, yaw: faceYaw });
        if (backKey.startsWith('house')) {
          roofs.push({ x: bbx, y: by + bbh, z: bbz, bw: bbw, rh: 2.2, bd: bbd, yaw: faceYaw });
        }
      }
    }
  }

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  unitBoxGeo.translate(0, 0.5, 0);
  const emitBuildingBatch = (items, mat) => {
    if (items.length === 0) return;
    const inst = new THREE.InstancedMesh(unitBoxGeo, mat, items.length);
    items.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.bw, b.bh, b.bd);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    group.add(inst);
  };

  emitBuildingBatch(batches.houseA, matHouseA);
  emitBuildingBatch(batches.houseB, matHouseB);
  emitBuildingBatch(batches.aptA, matAptA);
  emitBuildingBatch(batches.aptB, matAptB);
  emitBuildingBatch(batches.konbini, matKonbini);
  emitBuildingBatch(batches.ramen, matRamen);

  if (roofs.length > 0) {
    const gableGeo = createGableRoofGeometry(THREE);
    const roofInst = new THREE.InstancedMesh(gableGeo, roofMat, roofs.length);
    roofs.forEach((r, idx) => {
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.scale.set(r.bw, r.rh, r.bd);
      dummy.updateMatrix();
      roofInst.setMatrixAt(idx, dummy.matrix);
    });
    group.add(roofInst);
  }

  if (fences.length > 0) {
    const fInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.45, 0.25), wallFenceMat, fences.length);
    fences.forEach((f, idx) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, f.yaw, 0);
      dummy.scale.set(f.w, 1, 1);
      dummy.updateMatrix();
      fInst.setMatrixAt(idx, dummy.matrix);
    });
    group.add(fInst);
  }

  if (rooftops.length > 0) {
    const rtInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), waterTankMat, rooftops.length);
    rooftops.forEach((r, idx) => {
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.scale.set(r.w, r.h, r.d);
      dummy.updateMatrix();
      rtInst.setMatrixAt(idx, dummy.matrix);
    });
    group.add(rtInst);
  }

  if (vending.length > 0) {
    const vmInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.15, 1.9, 0.72),
      new THREE.MeshBasicMaterial({ color: 0xe6f8ff }),
      vending.length,
    );
    const vmGlowTex = !isDay ? createGlowTexture(THREE, '#aee8ff') : null;
    const vmGlowMat = !isDay
      ? new THREE.SpriteMaterial({
        map: vmGlowTex,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      : null;
    vending.forEach((v, idx) => {
      dummy.position.set(v.x, v.y, v.z);
      dummy.rotation.set(0, v.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      vmInst.setMatrixAt(idx, dummy.matrix);
      if (vmGlowMat) {
        const s = new THREE.Sprite(vmGlowMat);
        s.position.set(v.x, v.y + 0.1, v.z);
        s.scale.set(3.8, 3.8, 1);
        group.add(s);
      }
    });
    group.add(vmInst);
  }

  // 7. Streetlamps & Utility Poles
  const lamps = [];
  const poles = [];
  for (let i = 10; i < track.samples.length - 10; i += 22) {
    const sp = track.samples[i];
    if (!isClearOfIntersection(sp.s)) continue;
    for (const side of [-1, 1]) lamps.push({ sp, side });
    if (i % 44 === 10) {
      poles.push({ sp, side: -1 });
      poles.push({ sp, side: 1 });
    }
  }
  const lpPoleGeo = new THREE.CylinderGeometry(0.11, 0.15, 8.2, 6);
  lpPoleGeo.translate(0, 4.1, 0);
  const lpPoleMat = new THREE.MeshStandardMaterial({ color: 0x566070, metalness: 0.6, roughness: 0.45 });
  const lpPoleInst = new THREE.InstancedMesh(lpPoleGeo, lpPoleMat, lamps.length);
  const lpArmInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.8, 0.16, 0.16), lpPoleMat, lamps.length);
  const lpHeadInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.95, 0.18, 0.42),
    new THREE.MeshBasicMaterial({ color: isDay ? 0xe5e7eb : 0xf4f8ff }),
    lamps.length,
  );
  const lampGlowMat = !isDay
    ? new THREE.SpriteMaterial({
      map: createGlowTexture(THREE, '#fff0d4'),
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    : null;

  lamps.forEach(({ sp, side }, idx) => {
    const px = sp.pos.x + sp.right.x * side * (hw + 1.2);
    const pz = sp.pos.z + sp.right.z * side * (hw + 1.2);
    dummy.position.set(px, sp.pos.y, pz);
    dummy.rotation.set(0, sp.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lpPoleInst.setMatrixAt(idx, dummy.matrix);

    const ax = sp.pos.x + sp.right.x * side * (hw - 0.1);
    const az = sp.pos.z + sp.right.z * side * (hw - 0.1);
    dummy.position.set(ax, sp.pos.y + 8.15, az);
    dummy.updateMatrix();
    lpArmInst.setMatrixAt(idx, dummy.matrix);

    const hx = sp.pos.x + sp.right.x * side * (hw - 1.2);
    const hz = sp.pos.z + sp.right.z * side * (hw - 1.2);
    dummy.position.set(hx, sp.pos.y + 8.05, hz);
    dummy.updateMatrix();
    lpHeadInst.setMatrixAt(idx, dummy.matrix);

    if (lampGlowMat) {
      const spGlow = new THREE.Sprite(lampGlowMat);
      spGlow.position.set(hx, sp.pos.y + 7.9, hz);
      spGlow.scale.set(10.5, 10.5, 1);
      group.add(spGlow);
    }
  });
  group.add(lpPoleInst, lpArmInst, lpHeadInst);

  if (poles.length > 0) {
    const uGeo = new THREE.CylinderGeometry(0.14, 0.20, 10.2, 6);
    uGeo.translate(0, 5.1, 0);
    const uMat = new THREE.MeshStandardMaterial({ color: 0x3f4652, roughness: 0.92 });
    const uInst = new THREE.InstancedMesh(uGeo, uMat, poles.length);
    const xArmInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.16, 0.16), uMat, poles.length);
    poles.forEach(({ sp, side }, idx) => {
      const ux = sp.pos.x + sp.right.x * side * (hw + 3.6);
      const uz = sp.pos.z + sp.right.z * side * (hw + 3.6);
      dummy.position.set(ux, sp.pos.y + 0.15, uz);
      dummy.rotation.set(0, sp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      uInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(ux, sp.pos.y + 9.2, uz);
      dummy.updateMatrix();
      xArmInst.setMatrixAt(idx, dummy.matrix);
    });
    group.add(uInst, xArmInst);
  }

  // 8. Sidewalk Street Trees (bright sunlit green in day!)
  const treeSpots = [];
  for (let i = 14; i < track.samples.length - 14; i += 14) {
    const sp = track.samples[i];
    if (!isClearOfIntersection(sp.s)) continue;
    for (const side of [-1, 1]) {
      treeSpots.push({
        x: sp.pos.x + sp.right.x * side * (hw + 2.1),
        y: sp.pos.y + 0.2,
        z: sp.pos.z + sp.right.z * side * (hw + 2.1),
        scale: 0.85 + rand() * 0.35,
      });
    }
  }
  const tTrunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 2.8, 5);
  tTrunkGeo.translate(0, 1.4, 0);
  const tTrunkInst = new THREE.InstancedMesh(tTrunkGeo, new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 1.0 }), treeSpots.length);
  const tCanopyGeo = new THREE.DodecahedronGeometry(1.75, 0);
  tCanopyGeo.translate(0, 3.8, 0);
  const tCanopyInst = new THREE.InstancedMesh(
    tCanopyGeo,
    new THREE.MeshStandardMaterial({ color: isDay ? 0x2e7d47 : 0x1e4d36, roughness: 0.92, flatShading: true }),
    treeSpots.length,
  );
  treeSpots.forEach((t, idx) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.set(t.scale, t.scale, t.scale);
    dummy.updateMatrix();
    tTrunkInst.setMatrixAt(idx, dummy.matrix);
    tCanopyInst.setMatrixAt(idx, dummy.matrix);
  });
  group.add(tTrunkInst, tCanopyInst);

  // 9. Start Gate & Finish Gantry
  const buildGantry = (sPos, title, accent, checkered) => {
    const sp = track.sampleAtS(sPos);
    const gantry = new THREE.Group();
    gantry.position.set(sp.pos.x, sp.pos.y, sp.pos.z);
    gantry.rotation.y = sp.yaw;

    const pGeo = new THREE.BoxGeometry(0.55, 8.2, 0.55);
    const pMat = new THREE.MeshStandardMaterial({ color: 0x3b4455, metalness: 0.6, roughness: 0.45 });
    const lp = new THREE.Mesh(pGeo, pMat);
    lp.position.set(-(hw + 1.0), 4.1, 0);
    const rp = new THREE.Mesh(pGeo, pMat);
    rp.position.set(hw + 1.0, 4.1, 0);
    gantry.add(lp, rp);

    const bannerTex = createBannerTexture(THREE, title, accent, checkered);
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(track.roadWidth + 2.2, 1.75, 0.35),
      new THREE.MeshBasicMaterial({ map: bannerTex }),
    );
    banner.position.set(0, 7.2, 0);
    gantry.add(banner);

    const lineCanvas = document.createElement('canvas');
    lineCanvas.width = 512;
    lineCanvas.height = 32;
    const lctx = lineCanvas.getContext('2d');
    if (checkered) {
      for (let i = 0; i < 32; i++) {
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
      new THREE.PlaneGeometry(track.roadWidth - 0.6, checkered ? 2.0 : 0.8),
      new THREE.MeshBasicMaterial({ map: lineTex, transparent: true, side: THREE.DoubleSide }),
    );
    lineMesh.rotation.x = -Math.PI / 2;
    lineMesh.position.set(0, 0.04, 0);
    gantry.add(lineMesh);
    return gantry;
  };
  group.add(buildGantry(track.startS, isDay ? 'DAYTIME CITY START' : 'NIGHT RESIDENTIAL', isDay ? '#4ade80' : '#38bdf8', false));
  group.add(buildGantry(track.finishS, 'FINISH', '#f8fafc', true));

  // 10. Distant Skyline (pale daytime haze or glowing night towers) + Daytime Clouds
  const towerCount = 26;
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  towerGeo.translate(0, 0.5, 0);
  const towerMat = new THREE.MeshStandardMaterial({
    color: isDay ? 0x7694b8 : 0x0b101d,
    roughness: 1.0,
    fog: isDay,
  });
  const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
  const skyPts = [];
  const skyCols = [];
  for (let i = 0; i < towerCount; i++) {
    const tx = -220 + (i / (towerCount - 1)) * 1240 + (rand() - 0.5) * 40;
    const tz = -2250 - rand() * 520;
    const tw = 28 + rand() * 42;
    const th = 70 + rand() * 145;
    dummy.position.set(tx, -2, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(tw, th, tw);
    dummy.updateMatrix();
    towerInst.setMatrixAt(i, dummy.matrix);
    if (!isDay) {
      for (let k = 0; k < 14; k++) {
        skyPts.push(tx + (rand() - 0.5) * (tw * 0.85), 12 + rand() * (th - 18), tz + tw * 0.52);
        const warm = rand() > 0.35;
        skyCols.push(warm ? 1.0 : 0.65, warm ? 0.85 : 0.84, warm ? 0.52 : 1.0);
      }
      skyPts.push(tx, th + 2, tz);
      skyCols.push(1.0, 0.18, 0.18);
    }
  }
  group.add(towerInst);

  if (!isDay && skyPts.length > 0) {
    const skyGeo = new THREE.BufferGeometry();
    skyGeo.setAttribute('position', new THREE.Float32BufferAttribute(skyPts, 3));
    skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(skyCols, 3));
    group.add(new THREE.Points(skyGeo, new THREE.PointsMaterial({
      size: 5.2,
      sizeAttenuation: true,
      vertexColors: true,
      fog: false,
    })));
  }

  if (isDay) {
    const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78, fog: false });
    const cloudCount = 28;
    const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    for (let i = 0; i < cloudCount; i++) {
      dummy.position.set(-400 + rand() * 1600, 150 + rand() * 55, -200 - rand() * 2100);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(55 + rand() * 75, 10 + rand() * 8, 28 + rand() * 34);
      dummy.updateMatrix();
      cloudInst.setMatrixAt(i, dummy.matrix);
    }
    group.add(cloudInst);
  }

  return {
    group,
    minimapPoints: track.getMinimapPoints(6),
  };
}
