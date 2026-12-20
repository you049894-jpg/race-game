/**
 * TOUGE COCKPIT MOBILE - Right-Hand-Drive (RHD / 右ハンドル) 3D Cockpit Rig
 * with 3 Live Optical Mirrors (Center Room Mirror, Left Side Mirror, Right Side Mirror).
 *
 * Coordinate convention:
 *   - Car faces +Z, +Y up, car +X = LEFT, car -X = RIGHT.
 *   - Mirror cameras look backward (-Z) from the car; mirror textures apply
 *     wrapS = RepeatWrapping, repeat.x = -1, offset.x = 1 for true optical reflection
 *     so objects on the driver's RIGHT appear on the RIGHT of the mirror.
 */

function createMirrorTarget(THREE, width, height) {
  const rt = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
  });
  rt.texture.wrapS = THREE.RepeatWrapping;
  rt.texture.repeat.x = -1;
  rt.texture.offset.x = 1;
  return rt;
}

function createDashClusterTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = 'rgba(245,158,11,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 88);

  // Subtle decorative glowing instrument dials
  const drawDial = (cx, cy, r, accent) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 1.45);
    ctx.stroke();
  };
  drawDial(78, 56, 30, '#fbbf24');
  drawDial(178, 56, 30, '#ef4444');
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RPM', 78, 60);
  ctx.fillText('KM/H', 178, 60);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CockpitRig {
  constructor(THREE, spec) {
    this.THREE = THREE;
    this.spec = spec;
    this.root = new THREE.Group();
    this.cabinGroup = new THREE.Group();
    this.root.add(this.cabinGroup);

    // Elevated panoramic driver eye position in car local space (RHD: right side x = -0.20)
    this.eyeLocal = { x: -0.20, y: 1.19, z: -0.06 };

    // Live optical mirror render targets (sized for crisp mobile performance)
    this.roomRT = createMirrorTarget(THREE, 256, 96);
    this.leftRT = createMirrorTarget(THREE, 160, 112);
    this.rightRT = createMirrorTarget(THREE, 160, 112);

    this.roomCam = new THREE.PerspectiveCamera(42, 256 / 96, 0.5, 420);
    this.leftCam = new THREE.PerspectiveCamera(50, 160 / 112, 0.5, 360);
    this.rightCam = new THREE.PerspectiveCamera(50, 160 / 112, 0.5, 360);

    this._buildCockpit();
    this.setCarSpec(spec);
  }

  _buildCockpit() {
    const T = this.THREE;

    this.dashMat = new T.MeshStandardMaterial({ color: 0x141820, roughness: 0.85, metalness: 0.12 });
    this.trimMat = new T.MeshStandardMaterial({ color: 0x1d232e, roughness: 0.72, metalness: 0.22 });
    this.hoodMat = new T.MeshStandardMaterial({ color: 0x14161b, roughness: 0.34, metalness: 0.42 });
    this.fenderMat = new T.MeshStandardMaterial({ color: 0xf2f3f5, roughness: 0.34, metalness: 0.42 });
    this.metalMat = new T.MeshStandardMaterial({ color: 0x9aa3af, roughness: 0.35, metalness: 0.75 });
    this.redMarkerMat = new T.MeshBasicMaterial({ color: 0xef4444 });

    // 1. Open forward sightline (hood & front fenders removed for clear road visibility!)

    // 2. Slim & lowered dashboard top + lower cowling
    const dashTop = new T.Mesh(new T.BoxGeometry(1.76, 0.09, 0.44), this.dashMat);
    dashTop.position.set(0, 0.67, 0.62);
    this.cabinGroup.add(dashTop);

    const dashLower = new T.Mesh(new T.BoxGeometry(1.76, 0.24, 0.36), this.dashMat);
    dashLower.position.set(0, 0.46, 0.64);
    this.cabinGroup.add(dashLower);

    // RHD Driver Instrument Binnacle (low profile on right side)
    const binnacle = new T.Mesh(new T.BoxGeometry(0.42, 0.09, 0.20), this.trimMat);
    binnacle.position.set(-0.22, 0.74, 0.58);
    this.cabinGroup.add(binnacle);

    const clusterFace = new T.Mesh(
      new T.PlaneGeometry(0.34, 0.08),
      new T.MeshBasicMaterial({ map: createDashClusterTexture(T) }),
    );
    clusterFace.position.set(-0.22, 0.735, 0.475);
    clusterFace.rotation.y = Math.PI;
    this.cabinGroup.add(clusterFace);

    // 3. Ultra-slim A-Pillars positioned wide + raised windshield header
    const pillarGeo = new T.BoxGeometry(0.045, 0.74, 0.06);
    const pillarL = new T.Mesh(pillarGeo, this.trimMat);
    pillarL.position.set(0.82, 1.14, 0.52);
    pillarL.rotation.x = -0.58;
    pillarL.rotation.z = 0.14;
    const pillarR = new T.Mesh(pillarGeo, this.trimMat);
    pillarR.position.set(-0.82, 1.14, 0.52);
    pillarR.rotation.x = -0.58;
    pillarR.rotation.z = -0.14;
    this.cabinGroup.add(pillarL, pillarR);

    const roofHeader = new T.Mesh(new T.BoxGeometry(1.62, 0.06, 0.16), this.dashMat);
    roofHeader.position.set(0, 1.50, 0.36);
    this.cabinGroup.add(roofHeader);

    // Subtle door sills left & right
    const sillGeo = new T.BoxGeometry(0.08, 0.14, 1.1);
    const sillL = new T.Mesh(sillGeo, this.dashMat);
    sillL.position.set(0.82, 0.72, 0.12);
    const sillR = new T.Mesh(sillGeo, this.dashMat);
    sillR.position.set(-0.82, 0.72, 0.12);
    this.cabinGroup.add(sillL, sillR);

    // 4. 3D Rotating JDM 3-Spoke Steering Wheel (lowered below road horizon)
    this.wheelGroup = new T.Group();
    this.wheelGroup.position.set(-0.22, 0.69, 0.28);
    this.wheelGroup.rotation.x = 0.32;

    const rim = new T.Mesh(new T.TorusGeometry(0.165, 0.017, 10, 28), this.dashMat);
    this.wheelGroup.add(rim);

    // Red top-center rally marker at 12 o'clock (+Y)
    const topMark = new T.Mesh(new T.BoxGeometry(0.022, 0.036, 0.038), this.redMarkerMat);
    topMark.position.set(0, 0.165, 0);
    this.wheelGroup.add(topMark);

    // 3 metallic spokes + horn hub
    const spokeH = new T.Mesh(new T.BoxGeometry(0.30, 0.026, 0.016), this.metalMat);
    const spokeV = new T.Mesh(new T.BoxGeometry(0.030, 0.155, 0.016), this.metalMat);
    spokeV.position.set(0, -0.08, 0);
    const hub = new T.Mesh(new T.CylinderGeometry(0.042, 0.046, 0.035, 14), this.trimMat);
    hub.rotation.x = Math.PI / 2;
    this.wheelGroup.add(spokeH, spokeV, hub);

    const col = new T.Mesh(new T.CylinderGeometry(0.028, 0.032, 0.24, 10), this.dashMat);
    col.rotation.x = Math.PI / 2 + 0.32;
    col.position.set(-0.22, 0.65, 0.40);
    this.cabinGroup.add(col);
    this.cabinGroup.add(this.wheelGroup);

    // 5. Center Room Mirror (ルームミラー — raised to match elevated eye!)
    const roomFrame = new T.Group();
    roomFrame.position.set(-0.04, 1.39, 0.48);
    roomFrame.rotation.y = 0.08;

    const roomStem = new T.Mesh(new T.BoxGeometry(0.024, 0.12, 0.024), this.trimMat);
    roomStem.position.set(0, 0.08, 0.01);
    const roomBody = new T.Mesh(new T.BoxGeometry(0.38, 0.125, 0.028), this.trimMat);
    const roomGlass = new T.Mesh(
      new T.PlaneGeometry(0.355, 0.102),
      new T.MeshBasicMaterial({ map: this.roomRT.texture }),
    );
    roomGlass.position.set(0, 0, -0.016);
    roomGlass.rotation.y = Math.PI;
    roomFrame.add(roomStem, roomBody, roomGlass);
    this.cabinGroup.add(roomFrame);

    // 6. Left Side Mirror (左サイドミラー)
    const leftMirror = new T.Group();
    leftMirror.position.set(0.86, 1.01, 0.78);
    leftMirror.rotation.y = -0.34;

    const lArm = new T.Mesh(new T.BoxGeometry(0.14, 0.035, 0.055), this.fenderMat);
    lArm.position.set(-0.09, -0.01, 0.01);
    const lHousing = new T.Mesh(new T.BoxGeometry(0.24, 0.15, 0.055), this.fenderMat);
    const lGlass = new T.Mesh(
      new T.PlaneGeometry(0.21, 0.122),
      new T.MeshBasicMaterial({ map: this.leftRT.texture }),
    );
    lGlass.position.set(0, 0, -0.03);
    lGlass.rotation.y = Math.PI;
    leftMirror.add(lArm, lHousing, lGlass);
    this.cabinGroup.add(leftMirror);

    // 7. Right Side Mirror (右サイドミラー)
    const rightMirror = new T.Group();
    rightMirror.position.set(-0.84, 1.01, 0.66);
    rightMirror.rotation.y = 0.28;

    const rArm = new T.Mesh(new T.BoxGeometry(0.14, 0.035, 0.055), this.fenderMat);
    rArm.position.set(0.09, -0.01, 0.01);
    const rHousing = new T.Mesh(new T.BoxGeometry(0.24, 0.15, 0.055), this.fenderMat);
    const rGlass = new T.Mesh(
      new T.PlaneGeometry(0.21, 0.122),
      new T.MeshBasicMaterial({ map: this.rightRT.texture }),
    );
    rGlass.position.set(0, 0, -0.03);
    rGlass.rotation.y = Math.PI;
    rightMirror.add(rArm, rHousing, rGlass);
    this.cabinGroup.add(rightMirror);
  }

  setCarSpec(spec) {
    this.spec = spec;
    const is86 = spec.id === 'trueno86';
    this.fenderMat.color.set(spec.color);
    this.hoodMat.color.set(is86 ? '#14161b' : spec.color);
  }

  updateTransform(physics) {
    this.root.position.set(physics.x, physics.y, physics.z);
    this.root.rotation.y = physics.yaw;
    this.cabinGroup.rotation.x = (physics.pitch || 0) * 0.7;
    this.cabinGroup.rotation.z = (physics.roll || 0) * 0.7;

    // 3D wheel rotates identically to real steering wheel (+wheelAngleDeg = LEFT / CCW)
    const wheelRad = (physics.wheelAngleDeg || 0) * (Math.PI / 180);
    this.wheelGroup.rotation.z = -wheelRad;
  }

  /**
   * Renders the 3 live rear-view mirror RenderTargets.
   * ecoMode=false: renders Room Mirror every frame + alternates Left/Right (2 small passes/frame).
   * ecoMode=true:  round-robins 1 mirror per frame (ultra-smooth on older smartphones).
   */
  updateMirrors(renderer, scene, physics, hideObjects = [], frameCount = 0, ecoMode = false) {
    const sinY = Math.sin(physics.yaw);
    const cosY = Math.cos(physics.yaw);
    const leftX = cosY;
    const leftZ = -sinY;

    const placeMirrorCam = (cam, lx, ly, lz, yawOffset) => {
      const wx = physics.x + sinY * lz + leftX * lx;
      const wy = physics.y + ly;
      const wz = physics.z + cosY * lz + leftZ * lx;
      const lookYaw = physics.yaw + Math.PI + yawOffset;
      cam.position.set(wx, wy, wz);
      cam.lookAt(
        wx + Math.sin(lookYaw) * 40,
        wy - 0.55,
        wz + Math.cos(lookYaw) * 40,
      );
    };

    placeMirrorCam(this.roomCam, 0.0, 1.26, -0.9, 0.0);
    placeMirrorCam(this.leftCam, 1.02, 0.98, 0.25, -0.18);
    placeMirrorCam(this.rightCam, -1.02, 0.98, 0.25, 0.18);

    const prevVis = hideObjects.map((o) => o ? o.visible : false);
    hideObjects.forEach((o) => { if (o) o.visible = false; });

    const prevTarget = renderer.getRenderTarget();

    if (ecoMode) {
      const slot = frameCount % 3;
      if (slot === 0) {
        renderer.setRenderTarget(this.roomRT);
        renderer.render(scene, this.roomCam);
      } else if (slot === 1) {
        renderer.setRenderTarget(this.leftRT);
        renderer.render(scene, this.leftCam);
      } else {
        renderer.setRenderTarget(this.rightRT);
        renderer.render(scene, this.rightCam);
      }
    } else {
      // Room mirror every frame for crisp rival tracking behind
      renderer.setRenderTarget(this.roomRT);
      renderer.render(scene, this.roomCam);
      if (frameCount % 2 === 0) {
        renderer.setRenderTarget(this.leftRT);
        renderer.render(scene, this.leftCam);
      } else {
        renderer.setRenderTarget(this.rightRT);
        renderer.render(scene, this.rightCam);
      }
    }

    renderer.setRenderTarget(prevTarget);
    hideObjects.forEach((o, idx) => { if (o) o.visible = prevVis[idx]; });
  }

  getEyeWorldTransform(physics) {
    const sinY = Math.sin(physics.yaw);
    const cosY = Math.cos(physics.yaw);
    const leftX = cosY;
    const leftZ = -sinY;

    // Subtle dynamic head sway on braking / lateral G
    const swayLat = Math.max(-0.04, Math.min(0.04, (physics.roll || 0) * -0.5));
    const swayPitch = Math.max(-0.03, Math.min(0.03, (physics.pitch || 0) * 0.6));
    const lx = this.eyeLocal.x + swayLat;
    const ly = this.eyeLocal.y;
    const lz = this.eyeLocal.z;

    const ex = physics.x + sinY * lz + leftX * lx;
    const ey = physics.y + ly;
    const ez = physics.z + cosY * lz + leftZ * lx;

    const tx = ex + sinY * 28;
    const ty = ey - 0.65 + swayPitch * 10;
    const tz = ez + cosY * 28;

    return { ex, ey, ez, tx, ty, tz };
  }
}
