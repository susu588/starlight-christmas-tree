import * as THREE from 'three';

function seededRand(seed = 8848) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Razor-sharp wide horizontal anamorphic lens flare streaking cleanly across the night sky
function createAnamorphicFlareTexture() {
  const w = 1024;
  const h = 96;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const cx = w / 2;
  const cy = h / 2;

  // Wide soft lavender-white outer streak
  const outer = ctx.createLinearGradient(0, cy, w, cy);
  outer.addColorStop(0, 'rgba(220,200,255,0)');
  outer.addColorStop(0.22, 'rgba(226,205,255,0.18)');
  outer.addColorStop(0.45, 'rgba(255,244,255,0.68)');
  outer.addColorStop(0.5, 'rgba(255,255,255,1)');
  outer.addColorStop(0.55, 'rgba(255,244,255,0.68)');
  outer.addColorStop(0.78, 'rgba(226,205,255,0.18)');
  outer.addColorStop(1, 'rgba(220,200,255,0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, cy - 6, w, 12);

  // Ultra-crisp razor filament center line
  const razor = ctx.createLinearGradient(0, cy, w, cy);
  razor.addColorStop(0, 'rgba(255,255,255,0)');
  razor.addColorStop(0.32, 'rgba(255,248,255,0.45)');
  razor.addColorStop(0.5, 'rgba(255,255,255,1)');
  razor.addColorStop(0.68, 'rgba(255,248,255,0.45)');
  razor.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = razor;
  ctx.fillRect(0, cy - 1.5, w, 3);

  // Subtle core hotspot
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 38);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.35, 'rgba(255,240,255,0.48)');
  core.addColorStop(1, 'rgba(255,220,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Crisp geometric 8-point diffraction starburst texture (eliminates blurry candle-blob look!)
function createSharpStarburstTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;

  // Soft diamond halo
  const halo = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx * 0.72);
  halo.addColorStop(0, 'rgba(255,255,255,1)');
  halo.addColorStop(0.12, 'rgba(255,246,232,0.85)');
  halo.addColorStop(0.34, 'rgba(244,210,255,0.28)');
  halo.addColorStop(0.68, 'rgba(210,175,255,0.06)');
  halo.addColorStop(1, 'rgba(210,175,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const drawSpike = (angle, len, halfWidth, alpha) => {
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(-len, 0, len, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.42, `rgba(255,245,252,${alpha * 0.55})`);
    g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.58, `rgba(255,245,252,${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.lineTo(0, -halfWidth);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, halfWidth);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Primary sharp 4-point diffraction cross + delicate 45-deg secondary rays
  drawSpike(0, cx * 0.96, 8, 1.0);
  drawSpike(Math.PI / 2, cx * 0.88, 7.5, 0.96);
  drawSpike(Math.PI / 4, cx * 0.56, 4.5, 0.72);
  drawSpike(-Math.PI / 4, cx * 0.56, 4.5, 0.72);

  // Pinpoint brilliant center gem
  const core = ctx.createRadialGradient(cx, cx, 0, cx, cx, 26);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.55, 'rgba(255,252,240,0.85)');
  core.addColorStop(1, 'rgba(255,240,220,0)');
  ctx.fillStyle = core;
  ctx.fillRect(cx - 26, cx - 26, 52, 52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Sharp-cornered hollow 5-pointed star outline (for Classic Gold & Silver Frost themes)
function createHollowStarMesh(coreMat, glowMat, outerR = 0.66, innerR = 0.27) {
  const group = new THREE.Group();
  const verts = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    verts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }

  const up = new THREE.Vector3(0, 1, 0);
  const coreCornerGeo = new THREE.SphereGeometry(0.04, 10, 10);
  const glowCornerGeo = new THREE.SphereGeometry(0.08, 10, 10);

  for (let i = 0; i < 10; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % 10];
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());

    const coreRod = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, len, 10), coreMat);
    coreRod.position.copy(mid);
    coreRod.quaternion.copy(quat);

    const glowRod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, len, 10), glowMat);
    glowRod.position.copy(mid);
    glowRod.quaternion.copy(quat);

    const coreDot = new THREE.Mesh(coreCornerGeo, coreMat);
    coreDot.position.copy(a);
    const glowDot = new THREE.Mesh(glowCornerGeo, glowMat);
    glowDot.position.copy(a);

    group.add(glowRod, glowDot, coreRod, coreDot);
  }
  return group;
}

function createBellMesh(bellMat, clapperMat) {
  const group = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.001, 0.28),
    new THREE.Vector2(0.075, 0.27),
    new THREE.Vector2(0.115, 0.2),
    new THREE.Vector2(0.135, 0.06),
    new THREE.Vector2(0.185, -0.1),
    new THREE.Vector2(0.245, -0.18),
    new THREE.Vector2(0.22, -0.2),
    new THREE.Vector2(0.16, -0.16),
  ];
  const bellGeo = new THREE.LatheGeometry(profile, 20);
  const body = new THREE.Mesh(bellGeo, bellMat);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 8, 16), bellMat);
  ring.position.y = 0.31;
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), clapperMat);
  clapper.position.y = -0.19;
  group.add(body, ring, clapper);
  return group;
}

function createBowMesh(material) {
  const group = new THREE.Group();
  const loopGeo = new THREE.TorusGeometry(0.19, 0.055, 10, 20);
  const left = new THREE.Mesh(loopGeo, material);
  left.scale.set(1.2, 0.72, 0.48);
  left.position.set(-0.16, 0.05, 0);
  left.rotation.z = 0.34;

  const right = new THREE.Mesh(loopGeo, material);
  right.scale.set(1.2, 0.72, 0.48);
  right.position.set(0.16, 0.05, 0);
  right.rotation.z = -0.34;

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), material);
  const tailGeo = new THREE.PlaneGeometry(0.105, 0.38);
  const tailL = new THREE.Mesh(tailGeo, material);
  tailL.position.set(-0.1, -0.2, 0.01);
  tailL.rotation.z = -0.26;
  const tailR = new THREE.Mesh(tailGeo, material);
  tailR.position.set(0.1, -0.2, 0.01);
  tailR.rotation.z = 0.26;

  group.add(left, right, knot, tailL, tailR);
  return group;
}

function createGiftBoxMesh(boxColor, ribbonColor, size = 0.42, luminous = false) {
  const group = new THREE.Group();
  const boxMat = luminous
    ? new THREE.MeshPhysicalMaterial({
        color: boxColor,
        emissive: boxColor,
        emissiveIntensity: 0.26,
        metalness: 0.22,
        roughness: 0.26,
        clearcoat: 0.85,
      })
    : new THREE.MeshStandardMaterial({
        color: boxColor,
        metalness: 0.25,
        roughness: 0.36,
      });

  const ribMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    metalness: 0.82,
    roughness: 0.16,
    emissive: ribbonColor,
    emissiveIntensity: luminous ? 0.3 : 0.22,
  });

  const h = size * (luminous ? 0.94 : 0.9);
  const box = new THREE.Mesh(new THREE.BoxGeometry(size, h, size), boxMat);
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(size * 1.03, h * 1.03, size * 0.17), ribMat);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(size * 0.17, h * 1.03, size * 1.03), ribMat);
  const topLoopL = new THREE.Mesh(new THREE.TorusGeometry(size * 0.16, size * 0.044, 8, 14), ribMat);
  topLoopL.position.set(-size * 0.11, h * 0.54, 0);
  topLoopL.rotation.y = 0.3;
  const topLoopR = new THREE.Mesh(new THREE.TorusGeometry(size * 0.16, size * 0.044, 8, 14), ribMat);
  topLoopR.position.set(size * 0.11, h * 0.54, 0);
  topLoopR.rotation.y = -0.3;

  group.add(box, rib1, rib2, topLoopL, topLoopR);
  return group;
}

export class TreeOrnaments {
  constructor(isMobile = false) {
    this.isMobile = isMobile;
    this.themeStyle = 'stardust';
    this.group = new THREE.Group();
    this.ornamentGroup = new THREE.Group();
    this.classicDecorGroup = new THREE.Group();
    this.topperGroup = new THREE.Group();
    this.baseRingGroup = new THREE.Group();
    this.reflectionGroup = new THREE.Group();

    this.ornamentGroup.add(this.classicDecorGroup);
    this.group.add(this.ornamentGroup, this.topperGroup, this.baseRingGroup, this.reflectionGroup);

    this.rand = seededRand(122577);
    this._dummy = new THREE.Object3D();
    this._tmpVec = new THREE.Vector3();

    this._buildBaubles();
    this._buildBells();
    this._buildCrystals();
    this._buildBowsAndGifts();
    this._buildTopperStar();
    this._buildBaseGalaxyRings();
    this._buildFloorReflection();
  }

  _buildBaubles() {
    this.baubleCount = 46;
    const sphereGeo = new THREE.SphereGeometry(1, 20, 20);
    this.baubleMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.9,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 1.0,
    });
    this.baublesMesh = new THREE.InstancedMesh(sphereGeo, this.baubleMat, this.baubleCount);
    this.baublesData = [];

    for (let i = 0; i < this.baubleCount; i++) {
      const hRatio = 0.07 + (i / this.baubleCount) * 0.8;
      const angle = i * 2.39996 + (this.rand() - 0.5) * 0.32;
      const tiers = 10.0;
      const tierFlare = 1.0 + 0.14 * Math.pow(0.5 + 0.5 * Math.sin(hRatio * tiers * Math.PI * 2 - 0.4), 1.5);
      const r = Math.pow(1.0 - hRatio, 1.05) * 3.55 * tierFlare * (0.88 + this.rand() * 0.14);

      const treePos = new THREE.Vector3(
        Math.cos(angle) * r,
        -5.05 + hRatio * 10.1 + (this.rand() - 0.5) * 0.16,
        Math.sin(angle) * r
      );

      const st = this.rand() * Math.PI * 2;
      const sp = Math.acos(2 * this.rand() - 1);
      const sr = 7.5 + this.rand() * 11.5;
      const scatterPos = new THREE.Vector3(
        Math.sin(sp) * Math.cos(st) * sr * 1.25,
        Math.cos(sp) * sr * 0.72,
        Math.sin(sp) * Math.sin(st) * sr
      );

      const isAccent = i % 7 === 0 && hRatio < 0.6;
      const baseScale = isAccent ? 0.14 + this.rand() * 0.04 : 0.08 + this.rand() * 0.045;

      this.baublesData.push({
        treePos,
        scatterPos,
        baseScale,
        colorIdx: i % 6,
        phase: this.rand() * Math.PI * 2,
      });
    }

    this.ornamentGroup.add(this.baublesMesh);
  }

  _buildBells() {
    this.bellMat = new THREE.MeshPhysicalMaterial({
      color: '#f4ce6a',
      emissive: '#8f6312',
      emissiveIntensity: 0.32,
      metalness: 0.94,
      roughness: 0.16,
      clearcoat: 0.85,
    });
    const clapperMat = new THREE.MeshStandardMaterial({
      color: '#fff1b8',
      emissive: '#ffd670',
      emissiveIntensity: 0.45,
      metalness: 0.9,
      roughness: 0.12,
    });

    this.bells = [];
    const bellSpots = [
      { h: 0.18, a: 0.42, s: 1.02 },
      { h: 0.24, a: 2.35, s: 0.98 },
      { h: 0.3, a: 4.5, s: 0.96 },
      { h: 0.36, a: 1.15, s: 0.92 },
      { h: 0.44, a: 3.45, s: 0.88 },
      { h: 0.52, a: 5.55, s: 0.84 },
      { h: 0.6, a: 0.85, s: 0.8 },
      { h: 0.68, a: 2.9, s: 0.76 },
    ];

    bellSpots.forEach((spot, idx) => {
      const r = Math.pow(1.0 - spot.h, 1.04) * 3.55 + 0.14;
      const pos = new THREE.Vector3(
        Math.cos(spot.a) * r,
        -5.0 + spot.h * 10.1,
        Math.sin(spot.a) * r
      );
      const mesh = createBellMesh(this.bellMat, clapperMat);
      mesh.position.copy(pos);
      mesh.rotation.y = -spot.a + Math.PI / 2;
      mesh.rotation.z = idx % 2 === 0 ? 0.16 : -0.16;
      mesh.scale.setScalar(spot.s);

      this.bells.push({ mesh, baseScale: spot.s, phase: idx * 1.1 });
      this.classicDecorGroup.add(mesh);
    });
  }

  _buildCrystals() {
    // 18 faceted luminous diamond/starlight crystals glistening across the tree in ALL themes
    const crystalGeo = new THREE.OctahedronGeometry(0.14, 0);
    crystalGeo.scale(0.82, 1.4, 0.82);
    this.crystalMat = new THREE.MeshPhysicalMaterial({
      color: '#e8d8ff',
      emissive: '#a682ff',
      emissiveIntensity: 0.68,
      metalness: 0.35,
      roughness: 0.06,
      clearcoat: 1.0,
    });

    this.crystals = [];
    for (let i = 0; i < 18; i++) {
      const h = 0.12 + (i / 18) * 0.72;
      const a = i * 2.39996 + 1.2;
      const r = Math.pow(1.0 - h, 1.04) * 3.58 + 0.14;
      const mesh = new THREE.Mesh(crystalGeo, this.crystalMat);
      mesh.position.set(Math.cos(a) * r, -5.0 + h * 10.1, Math.sin(a) * r);
      mesh.rotation.y = a;
      const s = 0.78 + (1.0 - h) * 0.42;
      mesh.scale.setScalar(s);
      this.crystals.push({ mesh, baseScale: s, phase: i * 0.7 });
      this.ornamentGroup.add(mesh);
    }
  }

  _buildBowsAndGifts() {
    this.bowMat = new THREE.MeshStandardMaterial({
      color: '#cc1d2a',
      metalness: 0.28,
      roughness: 0.36,
      emissive: '#6e0d15',
      emissiveIntensity: 0.28,
      side: THREE.DoubleSide,
    });

    // Classic velvet bows & tree-mounted gift boxes (shown ONLY in Classic Gold / Silver Frost!)
    this.bows = [];
    const bowSpots = [
      { h: 0.22, a: 2.25, s: 1.12 },
      { h: 0.34, a: 0.25, s: 1.05 },
      { h: 0.45, a: 4.15, s: 1.0 },
      { h: 0.56, a: 2.0, s: 0.94 },
      { h: 0.66, a: 5.4, s: 0.86 },
      { h: 0.28, a: 4.9, s: 1.06 },
      { h: 0.4, a: 3.1, s: 0.98 },
      { h: 0.52, a: 1.05, s: 0.9 },
    ];

    bowSpots.forEach((spot) => {
      const r = Math.pow(1.0 - spot.h, 1.04) * 3.58 + 0.08;
      const pos = new THREE.Vector3(
        Math.cos(spot.a) * r,
        -5.0 + spot.h * 10.1,
        Math.sin(spot.a) * r
      );
      const mesh = createBowMesh(this.bowMat);
      mesh.position.copy(pos);
      mesh.lookAt(pos.x * 2, pos.y, pos.z * 2);
      mesh.scale.setScalar(spot.s);
      this.bows.push({ mesh, baseScale: spot.s });
      this.classicDecorGroup.add(mesh);
    });

    this.treeGifts = [];
    const giftSpecs = [
      { h: 0.14, a: 2.38, box: '#c41d29', rib: '#f5d278', size: 0.4 },
      { h: 0.16, a: 1.52, box: '#196e43', rib: '#f5d278', size: 0.42 },
      { h: 0.15, a: 0.42, box: '#c41d29', rib: '#f5d278', size: 0.38 },
      { h: 0.16, a: 3.65, box: '#196e43', rib: '#f5d278', size: 0.4 },
      { h: 0.26, a: 5.05, box: '#c41d29', rib: '#f5d278', size: 0.36 },
      { h: 0.34, a: 2.75, box: '#196e43', rib: '#f5d278', size: 0.34 },
      { h: 0.46, a: 0.9, box: '#c41d29', rib: '#f5d278', size: 0.32 },
    ];

    giftSpecs.forEach((spec, idx) => {
      const r = Math.pow(1.0 - spec.h, 1.04) * 3.45 + 0.06;
      const pos = new THREE.Vector3(
        Math.cos(spec.a) * r,
        -5.0 + spec.h * 10.1,
        Math.sin(spec.a) * r
      );
      const mesh = createGiftBoxMesh(spec.box, spec.rib, spec.size, false);
      mesh.position.copy(pos);
      mesh.rotation.y = -spec.a + (idx % 2 === 0 ? 0.35 : -0.25);
      mesh.rotation.z = idx % 2 === 0 ? 0.1 : -0.09;
      this.treeGifts.push({ mesh, baseScale: 1.0 });
      this.classicDecorGroup.add(mesh);
    });

    // 11 rich coral-rose & warm champagne satin gift boxes clustered tightly around the tree base!
    this.baseGifts = [];
    const baseSpecs = [
      { a: 0.18, r: 1.45, sz: 0.66, box: '#e89d58', rib: '#fff4d4' },
      { a: 0.72, r: 2.1, sz: 0.58, box: '#d93d62', rib: '#ffe29c' },
      { a: 1.28, r: 1.65, sz: 0.7, box: '#f2ba72', rib: '#d63454' },
      { a: 1.82, r: 2.25, sz: 0.54, box: '#c93458', rib: '#ffebb8' },
      { a: 2.38, r: 1.55, sz: 0.66, box: '#ebaa66', rib: '#fff2cf' },
      { a: 2.95, r: 2.15, sz: 0.56, box: '#d9456b', rib: '#ffe4a6' },
      { a: 3.55, r: 1.62, sz: 0.62, box: '#f0b66e', rib: '#cc3252' },
      { a: 4.18, r: 2.22, sz: 0.52, box: '#c83256', rib: '#ffebc0' },
      { a: 4.78, r: 1.7, sz: 0.68, box: '#e8a25e', rib: '#fff3d4' },
      { a: 5.38, r: 2.18, sz: 0.56, box: '#dd4268', rib: '#ffe3a2' },
      { a: 5.88, r: 1.48, sz: 0.6, box: '#f4c078', rib: '#d63856' },
    ];

    baseSpecs.forEach((s) => {
      const mesh = createGiftBoxMesh(s.box, s.rib, s.sz, true);
      mesh.position.set(Math.cos(s.a) * s.r, -5.24 + s.sz * 0.47, Math.sin(s.a) * s.r);
      mesh.rotation.y = s.a + 0.38;
      mesh.renderOrder = 3;
      this.baseGifts.push({ mesh, baseScale: 1.0 });
      this.ornamentGroup.add(mesh);
    });

    // Warm radiant rose-champagne light pool underneath the base gifts (matching photo-1.jpg base glow!)
    const poolCanvas = document.createElement('canvas');
    poolCanvas.width = 256;
    poolCanvas.height = 256;
    const pctx = poolCanvas.getContext('2d');
    const pg = pctx.createRadialGradient(128, 128, 6, 128, 128, 126);
    pg.addColorStop(0, 'rgba(255, 224, 186, 0.85)');
    pg.addColorStop(0.32, 'rgba(248, 152, 208, 0.52)');
    pg.addColorStop(0.68, 'rgba(176, 118, 255, 0.18)');
    pg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    pctx.fillStyle = pg;
    pctx.fillRect(0, 0, 256, 256);

    const poolTex = new THREE.CanvasTexture(poolCanvas);
    poolTex.colorSpace = THREE.SRGBColorSpace;
    this.basePoolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      color: '#ffdaf4',
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.basePoolMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 7.8), this.basePoolMat);
    this.basePoolMesh.rotation.x = -Math.PI / 2;
    this.basePoolMesh.position.y = -5.21;
    this.ornamentGroup.add(this.basePoolMesh);
  }

  _buildTopperStar() {
    // 1) Hollow 5-point star outline (featured in Classic Gold / Silver Frost)
    this.starCoreMat = new THREE.MeshBasicMaterial({ color: '#fffef4' });
    this.starGlowMat = new THREE.MeshBasicMaterial({
      color: '#ffd878',
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starMesh = createHollowStarMesh(this.starCoreMat, this.starGlowMat, 0.66, 0.27);
    this.starMesh.position.set(0, 5.56, 0);

    // 2) Crisp 8-point geometric diffraction starburst (prevents blurry white candle-blob!)
    const burstTex = createSharpStarburstTexture();
    this.starBurstMat = new THREE.SpriteMaterial({
      map: burstTex,
      color: '#fff6ff',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starBurst = new THREE.Sprite(this.starBurstMat);
    this.starBurst.position.set(0, 5.56, 0.04);
    this.starBurst.scale.set(3.2, 3.2, 1);

    // 3) Wide razor-sharp horizontal anamorphic lens flare streaking out across the dark sky!
    const flareTex = createAnamorphicFlareTexture();
    this.starFlareMat = new THREE.SpriteMaterial({
      map: flareTex,
      color: '#f8e6ff',
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starFlare = new THREE.Sprite(this.starFlareMat);
    this.starFlare.position.set(0, 5.56, -0.02);
    this.starFlare.scale.set(13.8, 0.64, 1);

    this.topperGroup.add(this.starFlare, this.starMesh, this.starBurst);
  }

  _buildBaseGalaxyRings() {
    // 4 concentric luminous stardust ripple rings made entirely of glittering particles (zero rigid wireframes!)
    const ringParticles = this.isMobile ? 3200 : 6800;
    const positions = new Float32Array(ringParticles * 3);
    const sizes = new Float32Array(ringParticles);
    const phases = new Float32Array(ringParticles);
    const ringSlots = new Float32Array(ringParticles);

    const orbitRadii = [3.15, 4.05, 5.15, 6.35];
    for (let i = 0; i < ringParticles; i++) {
      const i3 = i * 3;
      const band = i % orbitRadii.length;
      const targetR = orbitRadii[band];
      // Dense concentration right on the concentric wave crest + soft scatter outward
      const gauss = (this.rand() + this.rand() + this.rand() - 1.5) * (0.24 + band * 0.08);
      const r = targetR + gauss;
      const a = this.rand() * Math.PI * 2;
      positions[i3] = Math.cos(a) * r;
      positions[i3 + 1] = -5.23 + Math.sin(a * 4.0 + band) * 0.05 + (this.rand() - 0.5) * 0.09;
      positions[i3 + 2] = Math.sin(a) * r;

      const isSpark = this.rand() < 0.16;
      sizes[i] = isSpark ? 0.95 + this.rand() * 1.15 : 0.34 + Math.pow(this.rand(), 1.35) * 0.68;
      phases[i] = this.rand() * Math.PI * 2;
      ringSlots[i] = band / (orbitRadii.length - 1);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aBand', new THREE.BufferAttribute(ringSlots, 1));

    this.ringUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uColorA: { value: new THREE.Color('#fff0fb') },
      uColorB: { value: new THREE.Color('#d2aaff') },
      uOpacity: { value: 0.92 },
    };

    const ringMat = new THREE.ShaderMaterial({
      uniforms: this.ringUniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute float aBand;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vBand;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.45 + 0.55 * sin(uTime * 2.3 + aPhase * 6.0);
          float pulse = pow(max(0.0, sin(uTime * 2.0 - aBand * 4.2 + aPhase)), 4.0);
          gl_PointSize = clamp(aSize * (1.0 + pulse * 0.35) * uPixelRatio * (46.0 / max(2.0, -mv.z)), 1.0, 9.0);
          vAlpha = (tw + pulse * 0.5) * (1.0 - aBand * 0.18);
          vBand = aBand;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uOpacity;
        varying float vAlpha;
        varying float vBand;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;
          float core = exp(-r * r * 46.0);
          float halo = exp(-r * r * 14.0) * 0.24;
          vec3 col = mix(uColorA, uColorB, vBand * 0.68);
          col = mix(col, vec3(1.0), core * 0.45);
          gl_FragColor = vec4(col, clamp((core + halo) * vAlpha * uOpacity * 0.54, 0.0, 0.85));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.ringPoints = new THREE.Points(geom, ringMat);
    this.baseRingGroup.add(this.ringPoints);
  }

  _buildFloorReflection() {
    const reflCount = this.isMobile ? 2200 : 4200;
    const positions = new Float32Array(reflCount * 3);
    const sizes = new Float32Array(reflCount);
    const fades = new Float32Array(reflCount);
    const slots = new Float32Array(reflCount);

    for (let i = 0; i < reflCount; i++) {
      const i3 = i * 3;
      const hRatio = Math.pow(this.rand(), 1.55) * 0.46;
      const angle = this.rand() * Math.PI * 2;
      const coneR = Math.pow(1.0 - hRatio, 1.04) * 3.85 * (0.35 + 0.7 * this.rand());

      positions[i3] = Math.cos(angle) * coneR;
      positions[i3 + 1] = -5.28 - hRatio * 4.8;
      positions[i3 + 2] = Math.sin(angle) * coneR;
      sizes[i] = 0.52 + this.rand() * 1.05;
      fades[i] = Math.pow(1.0 - hRatio / 0.46, 1.65);
      slots[i] = this.rand();
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aFade', new THREE.BufferAttribute(fades, 1));
    geom.setAttribute('aSlot', new THREE.BufferAttribute(slots, 1));

    this.reflUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uFoliageColor: { value: new THREE.Color('#d8a8f4') },
      uWarmColor: { value: new THREE.Color('#ffe0a8') },
      uAccentColor: { value: new THREE.Color('#ff84c0') },
      uOpacity: { value: 0.46 },
    };

    const reflMat = new THREE.ShaderMaterial({
      uniforms: this.reflUniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aFade;
        attribute float aSlot;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vFade;
        varying float vSlot;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 1.1 + p.z * 1.5) * 0.04;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uPixelRatio * (58.0 / max(2.0, -mv.z)), 1.2, 12.0);
          vFade = aFade;
          vSlot = aSlot;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uFoliageColor;
        uniform vec3 uWarmColor;
        uniform vec3 uAccentColor;
        uniform float uOpacity;
        varying float vFade;
        varying float vSlot;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;
          float soft = exp(-r * r * 16.0);
          vec3 col = vSlot < 0.62 ? uFoliageColor : (vSlot < 0.86 ? uWarmColor : uAccentColor);
          gl_FragColor = vec4(col, soft * vFade * uOpacity * 0.56);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.reflPoints = new THREE.Points(geom, reflMat);
    this.reflectionGroup.add(this.reflPoints);
  }

  setTheme(theme) {
    this.themeStyle = theme.style || 'stardust';
    const colors = theme.baubleColors.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < this.baubleCount; i++) {
      this.baublesMesh.setColorAt(i, colors[this.baublesData[i].colorIdx % colors.length]);
    }
    if (this.baublesMesh.instanceColor) {
      this.baublesMesh.instanceColor.needsUpdate = true;
    }

    this.bowMat.color.set(theme.bowColor);
    this.crystalMat.color.set(this.themeStyle === 'stardust' ? theme.floorNear : '#cceeff');
    this.crystalMat.emissive.set(this.themeStyle === 'stardust' ? theme.ribbonGlow : '#58a6dc');

    this.starCoreMat.color.set(theme.starCore);
    this.starGlowMat.color.set(theme.starGlow);
    this.starBurstMat.color.set(theme.starGlow);
    this.starFlareMat.color.set(theme.starGlow);
    this.basePoolMat.color.set(theme.floorNear || '#ffdaf4');

    this.ringUniforms.uColorA.value.set(theme.floorNear || theme.ringColor);
    this.ringUniforms.uColorB.value.set(theme.floorMid || theme.ringColor);

    this.reflUniforms.uFoliageColor.value.set(theme.foliageMid);
    this.reflUniforms.uWarmColor.value.set(theme.accentWarm);
    this.reflUniforms.uAccentColor.value.set(theme.accentCrimson);
  }

  setPixelRatio(pr) {
    this.ringUniforms.uPixelRatio.value = pr;
    this.reflUniforms.uPixelRatio.value = pr;
  }

  update(time, dt, weights, settings, decorReveal = 1.0, starReveal = 1.0) {
    const treeW = weights.x * decorReveal;
    const scatterW = weights.y * decorReveal;
    const isClassic = this.themeStyle === 'classic';

    this.ornamentGroup.visible = settings.showOrnaments && decorReveal > 0.01;
    this.classicDecorGroup.visible = isClassic;
    this.topperGroup.visible = settings.showTopStar && weights.x > 0.04 && starReveal > 0.01;
    this.baseRingGroup.visible = settings.showBaseRing && decorReveal > 0.02;
    this.reflectionGroup.visible = settings.showReflection && treeW > 0.06;

    if (settings.showOrnaments) {
      const baubleVis = Math.max(treeW, scatterW * 0.55);
      const baubleStyleMul = isClassic ? 1.15 : 0.82;
      for (let i = 0; i < this.baubleCount; i++) {
        const b = this.baublesData[i];
        this._tmpVec.copy(b.treePos).lerp(b.scatterPos, 1.0 - treeW);
        if (scatterW > 0.01) {
          this._tmpVec.y += Math.sin(time * 0.7 + b.phase) * 0.25 * scatterW;
        }
        const s = b.baseScale * baubleStyleMul * (treeW + scatterW * 0.55) * Math.min(1, baubleVis * 1.4);
        this._dummy.position.copy(this._tmpVec);
        this._dummy.scale.setScalar(Math.max(0.0001, s));
        this._dummy.updateMatrix();
        this.baublesMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this.baublesMesh.instanceMatrix.needsUpdate = true;

      const decorScale = THREE.MathUtils.smoothstep(treeW, 0.28, 0.95);
      if (isClassic) {
        for (const b of this.bows) {
          b.mesh.visible = decorScale > 0.01;
          b.mesh.scale.setScalar(b.baseScale * decorScale);
        }
        for (const g of this.treeGifts) {
          g.mesh.visible = decorScale > 0.01;
          g.mesh.scale.setScalar(g.baseScale * decorScale);
        }
        for (const bell of this.bells) {
          bell.mesh.visible = decorScale > 0.01;
          bell.mesh.scale.setScalar(bell.baseScale * decorScale);
          bell.mesh.rotation.z = Math.sin(time * 1.6 + bell.phase) * 0.14;
        }
      }
      for (const g of this.baseGifts) {
        g.mesh.visible = decorScale > 0.01;
        g.mesh.scale.setScalar(g.baseScale * decorScale);
      }
      for (const c of this.crystals) {
        c.mesh.visible = decorScale > 0.01;
        c.mesh.scale.setScalar(c.baseScale * decorScale);
        c.mesh.rotation.y = time * 0.95 + c.phase;
      }
      this.basePoolMat.opacity = (isClassic ? 0.14 : 0.22) * decorScale;
    }

    // Crisp Starburst + Anamorphic Flare topper (lifted cleanly above apex so it stays razor-sharp!)
    if (this.topperGroup.visible) {
      const starS = THREE.MathUtils.smoothstep(weights.x, 0.2, 0.95) * starReveal;
      const pulse = 0.96 + 0.05 * Math.sin(time * 2.5);

      this.starMesh.visible = isClassic;
      if (isClassic) {
        this.starMesh.rotation.y = Math.sin(time * 0.7) * 0.16;
        this.starMesh.scale.setScalar(starS * pulse);
      }

      const burstSize = (isClassic ? 2.15 : 2.75) * pulse * starS;
      this.starBurst.scale.set(burstSize, burstSize, 1);
      this.starBurstMat.opacity = (isClassic ? 0.72 : 0.9) * starS;
      this.starBurstMat.rotation = Math.sin(time * 0.45) * 0.05;

      const flareW = (10.8 + 1.4 * Math.sin(time * 1.8)) * starS;
      this.starFlare.scale.set(flareW, 0.46 * starS, 1);
      this.starFlareMat.opacity = 0.72 * starS;
    }

    if (this.baseRingGroup.visible) {
      this.ringUniforms.uTime.value = time;
      this.ringPoints.rotation.y = -time * 0.12 * settings.rotationSpeed;
      const ringExpand = 1.0 + scatterW * 0.5;
      this.baseRingGroup.scale.set(ringExpand, 1, ringExpand);
      this.ringUniforms.uOpacity.value = 0.62 * (0.35 + 0.65 * treeW);
    }

    if (this.reflectionGroup.visible) {
      this.reflUniforms.uTime.value = time;
      this.reflUniforms.uOpacity.value = 0.45 * treeW * Math.min(1.3, settings.treeBrightness);
    }
  }
}
