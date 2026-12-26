import * as THREE from 'three';

const WILLOW_PALETTES = [
  ['#fff4cc', '#ffca4a', '#e88b24', '#bd5612'],
  ['#ffeed8', '#ffad54', '#f06e3e', '#c44234'],
  ['#ffe4ff', '#d878ff', '#9c4af2', '#642ad4'],
];

const CHRYSANTHEMUM_PALETTES = [
  ['#e8fbff', '#3cd8ff', '#3c7cff', '#985cff'],
  ['#ffe6fa', '#e462ff', '#ff54a8', '#ffb84d'],
  ['#fff4c2', '#ffd242', '#3ee8b8', '#3c9eff'],
  ['#ffe4f0', '#ff5ea8', '#ffbe4a', '#8c6eff'],
  ['#fff0d6', '#ffbc42', '#ff5e48', '#d63268'],
];

// 1) Bold wrapped gift box with bow
function sampleGiftBoxPoints(count = 420) {
  const pts = [];
  const pushLine = (x1, y1, x2, y2, n, isRibbon = false) => {
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1);
      pts.push({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 0.04,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 0.04,
        z: (Math.random() - 0.5) * 0.2,
        isRibbon,
      });
    }
  };

  pushLine(-1.25, -1.12, 1.25, -1.12, 38, false);
  pushLine(-1.25, 0.78, 1.25, 0.78, 38, false);
  pushLine(-1.25, -1.12, -1.25, 0.78, 34, false);
  pushLine(1.25, -1.12, 1.25, 0.78, 34, false);

  pushLine(-1.42, 0.78, 1.42, 0.78, 36, false);
  pushLine(-1.42, 1.18, 1.42, 1.18, 36, false);
  pushLine(-1.42, 0.78, -1.42, 1.18, 14, false);
  pushLine(1.42, 0.78, 1.42, 1.18, 14, false);

  pushLine(0, -1.12, 0, 1.18, 46, true);
  pushLine(-1.25, -0.1, 1.25, -0.1, 38, true);

  for (const side of [-1, 1]) {
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2;
      const cx = side * 0.52;
      const cy = 1.54;
      const rx = 0.52;
      const ry = 0.3;
      const rot = side * 0.35;
      const lx = Math.cos(a) * rx;
      const ly = Math.sin(a) * ry;
      pts.push({
        x: cx + lx * Math.cos(rot) - ly * Math.sin(rot),
        y: cy + lx * Math.sin(rot) + ly * Math.cos(rot),
        z: (Math.random() - 0.5) * 0.14,
        isRibbon: true,
      });
    }
  }
  return pts.slice(0, count);
}

// 2) Crisp giant 5-pointed star outline
function sampleStarPoints(count = 360) {
  const pts = [];
  const verts = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 1.75 : 0.72;
    verts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  const perEdge = Math.floor(count / 10);
  for (let i = 0; i < 10; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % 10];
    for (let k = 0; k < perEdge; k++) {
      const t = k / perEdge;
      pts.push({
        x: a.x + (b.x - a.x) * t + (Math.random() - 0.5) * 0.04,
        y: a.y + (b.y - a.y) * t + (Math.random() - 0.5) * 0.04,
        z: (Math.random() - 0.5) * 0.16,
      });
    }
  }
  return pts;
}

// 3) Grand double-layered romantic heart
function sampleHeartPoints(count = 380) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const isInner = i % 3 === 0;
    const s = isInner ? 0.072 : 0.112;
    const x = 16 * Math.pow(Math.sin(a), 3) * s;
    const y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * s;
    pts.push({
      x: x + (Math.random() - 0.5) * 0.05,
      y: y + (Math.random() - 0.5) * 0.05,
      z: (Math.random() - 0.5) * 0.18,
      isInner,
    });
  }
  return pts;
}

// 4) High-density custom Chinese/English sky text point cloud
function sampleTextPoints(text, maxPoints = 780) {
  const clean = (text || '圣诞快乐').trim().slice(0, 10) || '圣诞快乐';
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const len = clean.length;
  const fontSize = len <= 4 ? 116 : len <= 6 ? 88 : 66;
  ctx.font = `700 ${fontSize}px "Noto Serif SC", "Songti SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(clean, canvas.width / 2, canvas.height / 2);

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const candidates = [];
  const step = 3;

  for (let y = 0; y < canvas.height; y += step) {
    for (let x = 0; x < canvas.width; x += step) {
      const alpha = imgData[(y * canvas.width + x) * 4 + 3];
      if (alpha > 105) {
        candidates.push({
          x: ((x - canvas.width / 2) / canvas.height) * 3.85,
          y: -((y - canvas.height / 2) / canvas.height) * 3.85,
          z: (Math.random() - 0.5) * 0.2,
        });
      }
    }
  }

  if (candidates.length <= maxPoints) return candidates;
  const sampled = [];
  const stride = candidates.length / maxPoints;
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.min(candidates.length - 1, Math.floor(i * stride + Math.random() * stride * 0.5));
    sampled.push(candidates[idx]);
  }
  return sampled;
}

// Particle roles:
//   0 = normal fading spark / trail / glitter
//   1 = primary shell star (emits continuous glowing ember trail!)
//   2 = crossette/crackle parent star (emits trail AND splits into secondary starburst!)
//   3 = bright central burst flash
export class FireworksSystem {
  constructor(callbacks = {}, isMobile = false) {
    this.callbacks = callbacks;
    this.isMobile = isMobile;
    this.maxParticles = isMobile ? 16000 : 32000;
    this.group = new THREE.Group();

    const n = this.maxParticles;
    this.positions = new Float32Array(n * 3);
    this.colors = new Float32Array(n * 3);
    this.sizes = new Float32Array(n);
    this.alphas = new Float32Array(n);

    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.vz = new Float32Array(n);
    this.age = new Float32Array(n);
    this.life = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.gravity = new Float32Array(n);
    this.baseSize = new Float32Array(n);
    this.twinkle = new Float32Array(n);
    this.role = new Uint8Array(n);
    this.trailTimer = new Float32Array(n);
    this.active = new Uint8Array(n);
    this.cursor = 0;

    this.rockets = [];
    this.pendingLaunches = [];
    this.autoTimer = 0.65;
    this.autoCount = 0;
    this.cachedText = '';
    this.cachedTextPoints = [];
    this.giftPoints = sampleGiftBoxPoints(420);
    this.starPoints = sampleStarPoints(360);
    this.heartPoints = sampleHeartPoints(380);
    this._tmpColor = new THREE.Color();

    this._buildPoints();
  }

  _buildPoints() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geom.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geom.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    this.uniforms = {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vIsFlash;

        void main() {
          if (aAlpha <= 0.004) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vAlpha = 0.0;
            vIsFlash = 0.0;
            return;
          }
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float maxPx = aSize > 3.5 ? 74.0 : 24.0;
          gl_PointSize = clamp(aSize * uPixelRatio * (126.0 / max(2.8, -mv.z)), 1.3, maxPx);
          vColor = aColor;
          vAlpha = aAlpha;
          vIsFlash = step(3.5, aSize);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vIsFlash;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;

          if (vIsFlash > 0.5) {
            float flash = exp(-r * r * 18.0) * 0.65 + exp(-r * r * 6.0) * 0.22;
            gl_FragColor = vec4(mix(vColor, vec3(1.0, 0.98, 0.94), 0.45), clamp(flash * vAlpha, 0.0, 0.78));
            return;
          }

          vec2 p = abs(uv);
          float core = exp(-r * r * 48.0);
          float glow = exp(-r * r * 12.0) * 0.4;
          float glint = (exp(-p.y * 50.0) * exp(-p.x * 8.0) + exp(-p.x * 50.0) * exp(-p.y * 8.0)) * 0.26;
          vec3 col = mix(vColor, vec3(1.0, 0.98, 0.95), clamp(core * 0.42, 0.0, 1.0));
          gl_FragColor = vec4(col * 1.05, clamp((core + glow + glint) * vAlpha * 0.86, 0.0, 0.94));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(geom, mat);
    this.points.frustumCulled = false;
    this.group.add(this.points);
  }

  _spawnParticle(x, y, z, vx, vy, vz, r, g, b, size, life, drag, gravity, twinklePhase = 0, role = 0) {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxParticles;

    const i3 = idx * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;

    this.colors[i3] = r;
    this.colors[i3 + 1] = g;
    this.colors[i3 + 2] = b;

    this.vx[idx] = vx;
    this.vy[idx] = vy;
    this.vz[idx] = vz;
    this.age[idx] = 0;
    this.life[idx] = life;
    this.drag[idx] = drag;
    this.gravity[idx] = gravity;
    this.baseSize[idx] = size;
    this.sizes[idx] = size;
    this.alphas[idx] = 1.0;
    this.twinkle[idx] = twinklePhase;
    this.role[idx] = role;
    this.trailTimer[idx] = Math.random() * 0.025;
    this.active[idx] = 1;
  }

  _spawnFlash(x, y, z, col, scale = 1.0) {
    this._spawnParticle(
      x,
      y,
      z,
      0,
      0,
      0,
      col.r,
      col.g,
      col.b,
      6.4 * scale,
      0.34,
      0.92,
      0,
      0,
      3
    );
  }

  launchRocket({
    startX,
    startY = -4.6,
    startZ = -6.8,
    targetX,
    targetY,
    targetZ = -6.8,
    type = 'willow',
    scale = 1.35,
    text = '',
    delay = 0,
    userTriggered = false,
  }) {
    if (delay > 0) {
      this.pendingLaunches.push({
        delay,
        opts: { startX, startY, startZ, targetX, targetY, targetZ, type, scale, text, delay: 0, userTriggered },
      });
      return;
    }
    const sx = startX ?? targetX + (Math.random() - 0.5) * 2.2;
    const duration = 0.58 + Math.random() * 0.24;
    this.rockets.push({
      x: sx,
      y: startY,
      z: startZ,
      sx,
      sy: startY,
      sz: startZ,
      tx: targetX,
      ty: targetY,
      tz: targetZ,
      elapsed: 0,
      duration,
      type,
      scale,
      text,
      userTriggered,
      trailAcc: 0,
    });
  }

  burstAt(x, y, z, type = 'willow', scale = 1.35, text = '', userTriggered = false) {
    const cTmp = this._tmpColor;
    const mobileBudget = this.isMobile ? 0.62 : 1.0;
    this.callbacks.onBurst?.(type, userTriggered);

    if (type === 'gift') {
      const boxCol = new THREE.Color('#9ceeff');
      const ribCol = new THREE.Color('#ffe078');
      this._spawnFlash(x, y, z, ribCol, scale);
      const tilt = (Math.random() - 0.5) * 0.22;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);

      for (const p of this.giftPoints) {
        const rx = p.x * ct - p.y * st;
        const ry = p.x * st + p.y * ct;
        const spd = 4.9 * scale;
        const col = p.isRibbon ? ribCol : boxCol;
        this._spawnParticle(
          x,
          y,
          z,
          rx * spd,
          ry * spd,
          p.z * spd,
          col.r,
          col.g,
          col.b,
          p.isRibbon ? 1.3 : 1.12,
          3.4 + Math.random() * 0.8,
          0.946,
          -0.42,
          Math.random() * 14,
          0
        );
      }
      return;
    }

    if (type === 'star') {
      const cA = new THREE.Color('#fff9d6');
      const cB = new THREE.Color('#8eeeff');
      this._spawnFlash(x, y, z, cA, scale);
      for (let i = 0; i < this.starPoints.length; i++) {
        const p = this.starPoints[i];
        cTmp.copy(cA).lerp(cB, (i % 24) / 24);
        const spd = 4.65 * scale;
        this._spawnParticle(
          x,
          y,
          z,
          p.x * spd,
          p.y * spd,
          p.z * spd,
          cTmp.r,
          cTmp.g,
          cTmp.b,
          1.22,
          3.2 + Math.random() * 0.75,
          0.948,
          -0.44,
          Math.random() * 14,
          i % 4 === 0 ? 1 : 0
        );
      }
      return;
    }

    if (type === 'heart') {
      const cA = new THREE.Color('#ff8ec8');
      const cB = new THREE.Color('#ffe49e');
      this._spawnFlash(x, y, z, cA, scale);
      for (let i = 0; i < this.heartPoints.length; i++) {
        const p = this.heartPoints[i];
        cTmp.copy(cA).lerp(cB, p.isInner ? 0.82 : (Math.sin(i * 0.14) + 1) * 0.4);
        const spd = 4.55 * scale;
        this._spawnParticle(
          x,
          y,
          z,
          p.x * spd,
          p.y * spd,
          p.z * spd,
          cTmp.r,
          cTmp.g,
          cTmp.b,
          p.isInner ? 1.05 : 1.28,
          3.35 + Math.random() * 0.8,
          0.948,
          -0.4,
          Math.random() * 14,
          !p.isInner && i % 5 === 0 ? 1 : 0
        );
      }
      return;
    }

    if (type === 'text') {
      const targetStr = (text || '圣诞快乐').trim() || '圣诞快乐';
      if (targetStr !== this.cachedText) {
        this.cachedText = targetStr;
        this.cachedTextPoints = sampleTextPoints(targetStr, 780);
      }
      const cA = new THREE.Color('#fff7d6');
      const cB = new THREE.Color('#b6e8ff');
      this._spawnFlash(x, y, z, cA, scale * 0.9);
      for (const p of this.cachedTextPoints) {
        const mix = (p.x + 5.5) / 11.0;
        cTmp.copy(cA).lerp(cB, THREE.MathUtils.clamp(mix, 0, 1));
        const spd = 2.65 * scale;
        this._spawnParticle(
          x,
          y,
          z,
          p.x * spd,
          p.y * spd,
          p.z * spd,
          cTmp.r,
          cTmp.g,
          cTmp.b,
          1.12,
          4.1 + Math.random() * 0.75,
          0.94,
          -0.18,
          Math.random() * 14,
          0
        );
      }
      return;
    }

    if (type === 'doubleRing') {
      // Giant tilted 3D double cosmic starburst rings
      const pal = CHRYSANTHEMUM_PALETTES[Math.floor(Math.random() * CHRYSANTHEMUM_PALETTES.length)].map(
        (h) => new THREE.Color(h)
      );
      this._spawnFlash(x, y, z, pal[0], scale * 1.15);
      const tiltX = (Math.random() - 0.5) * 0.85;
      const tiltZ = (Math.random() - 0.5) * 0.7;
      const cx = Math.cos(tiltX);
      const sx = Math.sin(tiltX);
      const cz = Math.cos(tiltZ);
      const sz = Math.sin(tiltZ);

      const rings = [
        { count: Math.floor(88 * mobileBudget), speed: 12.2 * scale, col: pal[1], size: 1.4, role: 1 },
        { count: Math.floor(56 * mobileBudget), speed: 7.4 * scale, col: pal[2], size: 1.15, role: 1 },
      ];
      for (const ring of rings) {
        for (let i = 0; i < ring.count; i++) {
          const a = (i / ring.count) * Math.PI * 2;
          const lx = Math.cos(a);
          const ly = Math.sin(a);
          const lz = (Math.random() - 0.5) * 0.14;
          const y1 = ly * cx - lz * sx;
          const z1 = ly * sx + lz * cx;
          const dx = lx * cz - y1 * sz;
          const dy = lx * sz + y1 * cz;
          const dz = z1;
          const spd = ring.speed * (0.94 + Math.random() * 0.12);
          this._spawnParticle(
            x,
            y,
            z,
            dx * spd,
            dy * spd,
            dz * spd,
            ring.col.r,
            ring.col.g,
            ring.col.b,
            ring.size,
            2.35 + Math.random() * 0.85,
            0.964,
            -2.1,
            Math.random() * 14,
            ring.role
          );
        }
      }
      return;
    }

    if (type === 'crackle') {
      // High-altitude giant crossette burst whose primary stars crackle & split mid-fall!
      const pal = CHRYSANTHEMUM_PALETTES[Math.floor(Math.random() * CHRYSANTHEMUM_PALETTES.length)].map(
        (h) => new THREE.Color(h)
      );
      this._spawnFlash(x, y, z, pal[0], scale * 1.25);

      const mainStars = Math.floor(78 * mobileBudget);
      for (let i = 0; i < mainStars; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = (9.2 + Math.random() * 4.8) * scale;
        const dx = Math.sin(phi) * Math.cos(theta);
        const dy = Math.cos(phi);
        const dz = Math.sin(phi) * Math.sin(theta);
        const col = pal[i % 2 === 0 ? 1 : 2];
        const isSplitter = i % 3 === 0;
        this._spawnParticle(
          x,
          y,
          z,
          dx * spd,
          dy * spd,
          dz * spd,
          col.r,
          col.g,
          col.b,
          isSplitter ? 1.55 : 1.28,
          1.45 + Math.random() * 0.55,
          0.966,
          -2.4,
          Math.random() * 14,
          isSplitter ? 2 : 1
        );
      }

      // Luminous contrasting inner peony burst
      const innerCount = Math.floor(72 * mobileBudget);
      for (let i = 0; i < innerCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = (4.8 + Math.random() * 2.4) * scale;
        const dx = Math.sin(phi) * Math.cos(theta);
        const dy = Math.cos(phi);
        const dz = Math.sin(phi) * Math.sin(theta);
        this._spawnParticle(
          x,
          y,
          z,
          dx * spd,
          dy * spd,
          dz * spd,
          pal[0].r,
          pal[0].g,
          pal[0].b,
          1.08,
          1.8 + Math.random() * 0.65,
          0.958,
          -1.6,
          Math.random() * 12,
          0
        );
      }
      return;
    }

    if (type === 'willow') {
      // GIANT cascading golden weeping-willow waterfall filling half the night sky!
      const pal = WILLOW_PALETTES[Math.floor(Math.random() * WILLOW_PALETTES.length)].map(
        (h) => new THREE.Color(h)
      );
      this._spawnFlash(x, y, z, pal[0], scale * 1.35);

      const rays = Math.floor(135 * mobileBudget * Math.min(1.35, scale * 0.92));
      for (let i = 0; i < rays; i++) {
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const speed = (8.8 + Math.random() * 6.4) * scale;
        const dx = Math.sin(phi) * Math.cos(theta);
        const dy = Math.cos(phi);
        const dz = Math.sin(phi) * Math.sin(theta);

        // Primary star head emits true continuous drooping ember trail!
        this._spawnParticle(
          x,
          y,
          z,
          dx * speed,
          dy * speed,
          dz * speed,
          pal[0].r,
          pal[0].g,
          pal[0].b,
          1.45,
          2.65 + Math.random() * 1.15,
          0.968,
          -3.15,
          Math.random() * 14,
          1
        );

        // Inner warm halo strand
        this._spawnParticle(
          x,
          y,
          z,
          dx * speed * 0.72,
          dy * speed * 0.72,
          dz * speed * 0.72,
          pal[1].r,
          pal[1].g,
          pal[1].b,
          0.98,
          2.3 + Math.random() * 0.95,
          0.964,
          -2.8,
          Math.random() * 14,
          0
        );
      }

      // Lush cascading slow-falling golden glitter rain embers
      const rainCount = Math.floor(90 * mobileBudget);
      for (let r = 0; r < rainCount; r++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.random() * 5.8 * scale;
        this._spawnParticle(
          x + Math.cos(ang) * rad,
          y + (Math.random() - 0.35) * 4.5 * scale,
          z + (Math.random() - 0.5) * 2.2,
          (Math.random() - 0.5) * 0.45,
          -1.8 - Math.random() * 2.4,
          (Math.random() - 0.5) * 0.35,
          pal[r % 2 === 0 ? 0 : 1].r,
          pal[r % 2 === 0 ? 0 : 1].g,
          pal[r % 2 === 0 ? 0 : 1].b,
          0.86,
          2.9 + Math.random() * 1.35,
          0.986,
          -0.75,
          Math.random() * 16,
          0
        );
      }
      return;
    }

    // Grand Multi-Color Sky-Spanning Chrysanthemum (with continuous comet tails + inner bright pistil)
    const pal = CHRYSANTHEMUM_PALETTES[Math.floor(Math.random() * CHRYSANTHEMUM_PALETTES.length)].map(
      (h) => new THREE.Color(h)
    );
    this._spawnFlash(x, y, z, pal[0], scale * 1.28);

    const outerCount = Math.floor(132 * mobileBudget * Math.min(1.3, scale * 0.92));
    for (let i = 0; i < outerCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = (9.4 + Math.random() * 5.4) * scale;
      const dx = Math.sin(phi) * Math.cos(theta);
      const dy = Math.cos(phi);
      const dz = Math.sin(phi) * Math.sin(theta);
      const col = pal[i % 2 === 0 ? 1 : 2];

      this._spawnParticle(
        x,
        y,
        z,
        dx * speed,
        dy * speed,
        dz * speed,
        col.r,
        col.g,
        col.b,
        1.42,
        2.35 + Math.random() * 0.95,
        0.965,
        -2.25,
        Math.random() * 16,
        1
      );
      // Secondary trailing tail layer
      this._spawnParticle(
        x,
        y,
        z,
        dx * speed * 0.78,
        dy * speed * 0.78,
        dz * speed * 0.78,
        pal[3].r,
        pal[3].g,
        pal[3].b,
        0.95,
        1.95 + Math.random() * 0.8,
        0.96,
        -1.95,
        Math.random() * 16,
        0
      );
    }

    // Contrasting glittering inner peony core
    const innerCount = Math.floor(84 * mobileBudget);
    for (let i = 0; i < innerCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = (4.8 + Math.random() * 1.9) * scale;
      const dx = Math.sin(phi) * Math.cos(theta);
      const dy = Math.cos(phi);
      const dz = Math.sin(phi) * Math.sin(theta);
      this._spawnParticle(
        x,
        y,
        z,
        dx * spd,
        dy * spd,
        dz * spd,
        pal[0].r,
        pal[0].g,
        pal[0].b,
        1.08,
        1.75 + Math.random() * 0.6,
        0.954,
        -1.4,
        Math.random() * 14,
        0
      );
    }
  }

  _textBurstCoords(isPanorama = false) {
    if (isPanorama) {
      return { x: 0, y: 11.4, z: -7.5, scale: 1.55 };
    }
    const isNarrow = window.innerWidth < 768;
    // Desktop: high open dark sky ABOVE the right blessing card & right of the star topper (zero overlap with code poem or blessing!)
    // Mobile: high center sky well above the star topper.
    return isNarrow
      ? { x: 0, y: 8.4, z: -4.8, scale: 0.95 }
      : { x: 6.2, y: 7.4, z: -6.4, scale: 1.0 };
  }

  launchSalvo(preset, customText = '圣诞快乐', isPanorama = false, scaleMul = 1.25, userTriggered = false) {
    const s = Math.max(0.7, scaleMul);
    if (preset === 'opening') {
      this.launchRocket({ targetX: -8.6, targetY: 4.8, targetZ: -7.2, type: 'chrysanthemum', scale: 1.18 * s });
      this.launchRocket({ targetX: 8.8, targetY: 5.2, targetZ: -7.5, type: 'willow', scale: 1.24 * s, delay: 0.22 });
    } else if (preset === 'wings') {
      this.launchRocket({ targetX: -9.2, targetY: 4.4, targetZ: -7.2, type: 'crackle', scale: 1.22 * s });
      this.launchRocket({ targetX: 9.2, targetY: 4.6, targetZ: -7.2, type: 'willow', scale: 1.28 * s, delay: 0.25 });
    } else if (preset === 'climax') {
      this.launchRocket({ targetX: -7.6, targetY: 4.8, targetZ: -6.5, type: 'willow', scale: 1.42 * s });
      this.launchRocket({ targetX: 7.8, targetY: 5.0, targetZ: -6.5, type: 'willow', scale: 1.42 * s, delay: 0.14 });
      this.launchRocket({ targetX: -11.4, targetY: 6.4, targetZ: -8.6, type: 'chrysanthemum', scale: 1.3 * s, delay: 0.34 });
      this.launchRocket({ targetX: 11.4, targetY: 6.2, targetZ: -8.6, type: 'crackle', scale: 1.3 * s, delay: 0.46 });
      this.launchRocket({ targetX: 0.0, targetY: 8.4, targetZ: -8.8, type: 'doubleRing', scale: 1.28 * s, delay: 0.65 });
    } else if (preset === 'gift') {
      this.launchRocket({ targetX: -8.0, targetY: 4.8, targetZ: -6.5, type: 'gift', scale: 1.52 * s });
      this.launchRocket({ targetX: 8.4, targetY: 5.8, targetZ: -7.2, type: 'star', scale: 1.46 * s, delay: 0.24 });
    } else if (preset === 'text') {
      const pos = this._textBurstCoords(isPanorama);
      this.launchRocket({
        startX: pos.x * 0.82,
        targetX: pos.x,
        targetY: pos.y,
        targetZ: pos.z,
        type: 'text',
        scale: pos.scale * Math.min(1.25, s),
        text: customText,
        userTriggered,
      });
    } else {
      // Grand celebratory multi-shell finale salvo (user button / ☝️ gesture)
      const types = ['willow', 'chrysanthemum', 'crackle', 'doubleRing'];
      const pick = () => types[Math.floor(Math.random() * types.length)];
      this.launchRocket({
        targetX: -6.8 - Math.random() * 4.2,
        targetY: 4.2 + Math.random() * 2.8,
        targetZ: -6.6,
        type: 'willow',
        scale: (1.28 + Math.random() * 0.22) * s,
        userTriggered,
      });
      this.launchRocket({
        targetX: 6.8 + Math.random() * 4.2,
        targetY: 4.4 + Math.random() * 2.8,
        targetZ: -6.8,
        type: pick(),
        scale: (1.26 + Math.random() * 0.22) * s,
        delay: 0.16,
        userTriggered,
      });
      this.launchRocket({
        targetX: (Math.random() < 0.5 ? -1 : 1) * (10.5 + Math.random() * 2.2),
        targetY: 6.2 + Math.random() * 1.8,
        targetZ: -8.2,
        type: 'crackle',
        scale: 1.22 * s,
        delay: 0.36,
        userTriggered,
      });

      const roll = Math.random();
      if (roll < 0.32) {
        const pos = this._textBurstCoords(isPanorama);
        this.launchRocket({
          targetX: pos.x,
          targetY: pos.y,
          targetZ: pos.z,
          type: 'text',
          scale: pos.scale,
          text: customText,
          delay: 0.52,
          userTriggered,
        });
      } else if (roll < 0.72) {
        const shaped = Math.random() < 0.35 ? 'heart' : Math.random() < 0.65 ? 'star' : 'gift';
        this.launchRocket({
          targetX: -7.4 - Math.random() * 2.2,
          targetY: 5.0 + Math.random() * 1.8,
          targetZ: -6.6,
          type: shaped,
          scale: 1.46 * Math.min(1.25, s),
          delay: 0.48,
          userTriggered,
        });
      }
    }
  }

  setPixelRatio(pr) {
    this.uniforms.uPixelRatio.value = pr;
  }

  clear() {
    this.rockets.length = 0;
    this.pendingLaunches.length = 0;
    this.active.fill(0);
    this.alphas.fill(0);
    this.points.geometry.getAttribute('aAlpha').needsUpdate = true;
  }

  clearAuto() {
    this.pendingLaunches = this.pendingLaunches.filter((item) => item.opts?.userTriggered);
    this.rockets = this.rockets.filter((r) => r.userTriggered);
    // Gently accelerate fade-out of active sky sparks so turning off fireworks feels immediate
    for (let i = 0; i < this.maxParticles; i++) {
      if (this.active[i]) {
        this.ages[i] = Math.max(this.ages[i], this.lifetimes[i] * 0.72);
      }
    }
  }

  update(time, dt, settings, introActive = false) {
    const isPanorama = settings.cameraPreset === 'panorama';
    const scaleMul = (settings.fireworkScale ?? 1.05) * 0.86;

    // If continuous fireworks are turned OFF, clear pending automatic volleys immediately
    if (!settings.showFireworks) {
      this.pendingLaunches = this.pendingLaunches.filter((item) => item.opts?.userTriggered);
    }

    // Drain staggered volley launch queue
    for (let i = this.pendingLaunches.length - 1; i >= 0; i--) {
      this.pendingLaunches[i].delay -= dt;
      if (this.pendingLaunches[i].delay <= 0) {
        const item = this.pendingLaunches.splice(i, 1)[0];
        this.launchRocket(item.opts);
      }
    }

    // Lush automatic grand fireworks rhythm (staggered 2-3 shell volleys!)
    if (settings.showFireworks && !introActive) {
      this.autoTimer -= dt;
      if (this.autoTimer <= 0) {
        this.autoCount++;
        const side = this.autoCount % 2 === 0 ? 1 : -1;
        const spreadX = isPanorama ? 15.5 : 11.8;

        if (settings.showShapedFireworks && this.autoCount % 7 === 0) {
          // Pair upper-left text firework with a graceful counter-balancing willow on far right
          const pos = this._textBurstCoords(isPanorama);
          this.launchRocket({
            targetX: pos.x,
            targetY: pos.y,
            targetZ: pos.z,
            type: 'text',
            scale: pos.scale,
            text: settings.fireworkText,
          });
          this.launchRocket({
            targetX: 8.6 + Math.random() * 3.0,
            targetY: 5.8 + Math.random() * 1.8,
            targetZ: -8.2,
            type: 'willow',
            scale: 1.18 * scaleMul,
            delay: 0.35,
          });
          this.autoTimer = 2.6;
        } else if (settings.showShapedFireworks && this.autoCount % 4 === 0) {
          const shapes = ['heart', 'star', 'gift'];
          const shapeType = shapes[Math.floor(this.autoCount / 4) % shapes.length];
          this.launchRocket({
            targetX: -6.8 - Math.random() * 3.2,
            targetY: 4.8 + Math.random() * 2.2,
            targetZ: -6.8,
            type: shapeType,
            scale: 1.44 * Math.min(1.3, scaleMul),
          });
          this.launchRocket({
            targetX: 7.4 + Math.random() * 3.6,
            targetY: 5.2 + Math.random() * 2.4,
            targetZ: -7.4,
            type: Math.random() < 0.5 ? 'willow' : 'chrysanthemum',
            scale: (1.16 + Math.random() * 0.24) * scaleMul,
            delay: 0.28,
          });
          this.autoTimer = 2.1;
        } else {
          // Multi-shell staggered sky volley (left + right + occasional high center)
          const pool = ['willow', 'chrysanthemum', 'crackle', 'doubleRing'];
          const t1 = pool[Math.floor(Math.random() * pool.length)];
          const t2 = Math.random() < 0.52 ? 'willow' : pool[Math.floor(Math.random() * pool.length)];

          this.launchRocket({
            targetX: side * (5.6 + Math.random() * (spreadX - 5.6)),
            targetY: 3.6 + Math.random() * 4.2,
            targetZ: -6.0 - Math.random() * 2.6,
            type: t1,
            scale: (1.12 + Math.random() * 0.32) * scaleMul,
          });
          this.launchRocket({
            targetX: -side * (6.2 + Math.random() * (spreadX - 6.2)),
            targetY: 4.0 + Math.random() * 4.0,
            targetZ: -6.8 - Math.random() * 2.4,
            type: t2,
            scale: (1.06 + Math.random() * 0.3) * scaleMul,
            delay: 0.24 + Math.random() * 0.28,
          });

          if (!this.isMobile && Math.random() < 0.48) {
            this.launchRocket({
              targetX: (Math.random() - 0.5) * 16.0,
              targetY: 6.4 + Math.random() * 2.4,
              targetZ: -8.6,
              type: Math.random() < 0.5 ? 'crackle' : 'willow',
              scale: (1.05 + Math.random() * 0.25) * scaleMul,
              delay: 0.55,
            });
          }

          const freqFactor = THREE.MathUtils.clamp(1.25 / Math.max(0.65, scaleMul), 0.72, 1.45);
          this.autoTimer = (1.35 + Math.random() * 0.95) * freqFactor;
        }
      }
    }

    // Update ascending firework rockets with glowing golden comet tails
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.elapsed += dt;
      const p = Math.min(1, r.elapsed / r.duration);
      const ease = 1 - Math.pow(1 - p, 2.15);

      r.x = THREE.MathUtils.lerp(r.sx, r.tx, p);
      r.y = THREE.MathUtils.lerp(r.sy, r.ty, ease);
      r.z = THREE.MathUtils.lerp(r.sz, r.tz, p);

      r.trailAcc += dt;
      if (r.trailAcc >= 0.012) {
        r.trailAcc = 0;
        this._spawnParticle(
          r.x,
          r.y,
          r.z,
          (Math.random() - 0.5) * 0.35,
          -0.75,
          (Math.random() - 0.5) * 0.35,
          1.0,
          0.93,
          0.74,
          0.92,
          0.48,
          0.93,
          -1.1,
          0,
          0
        );
      }

      if (p >= 1) {
        this.burstAt(r.tx, r.ty, r.tz, r.type, r.scale, r.text, r.userTriggered);
        this.rockets.splice(i, 1);
      }
    }

    const stepDragScale = dt * 60;
    let anyDirty = false;
    const n = this.maxParticles;

    for (let i = 0; i < n; i++) {
      if (!this.active[i]) continue;
      anyDirty = true;

      this.age[i] += dt;
      const lifeRatio = this.age[i] / this.life[i];
      if (lifeRatio >= 1) {
        this.active[i] = 0;
        this.alphas[i] = 0;
        this.role[i] = 0;
        continue;
      }

      const d = Math.pow(this.drag[i], stepDragScale);
      this.vx[i] *= d;
      this.vy[i] = this.vy[i] * d + this.gravity[i] * dt;
      this.vz[i] *= d;

      const i3 = i * 3;
      const px = this.positions[i3] + this.vx[i] * dt;
      const py = this.positions[i3 + 1] + this.vy[i] * dt;
      const pz = this.positions[i3 + 2] + this.vz[i] * dt;
      this.positions[i3] = px;
      this.positions[i3 + 1] = py;
      this.positions[i3 + 2] = pz;

      const pRole = this.role[i];
      if (pRole === 1 || pRole === 2) {
        // Continuous glowing spark trails behind primary firework shells!
        this.trailTimer[i] += dt;
        const interval = this.isMobile ? 0.048 : 0.032;
        if (this.trailTimer[i] >= interval && lifeRatio < 0.84) {
          this.trailTimer[i] = 0;
          const cr = this.colors[i3];
          const cg = this.colors[i3 + 1];
          const cb = this.colors[i3 + 2];
          this._spawnParticle(
            px,
            py,
            pz,
            this.vx[i] * 0.12 + (Math.random() - 0.5) * 0.35,
            this.vy[i] * 0.12 + (Math.random() - 0.5) * 0.35,
            this.vz[i] * 0.12 + (Math.random() - 0.5) * 0.35,
            Math.min(1, cr * 1.05),
            cg * 0.92,
            cb * 0.86,
            this.baseSize[i] * 0.54,
            0.42 + Math.random() * 0.28,
            0.92,
            -0.95,
            Math.random() * 14,
            0
          );
        }

        // Crossette / crackle secondary mid-air sub-burst!
        if (pRole === 2 && lifeRatio >= 0.72) {
          this.role[i] = 0;
          const cr = this.colors[i3];
          const cg = this.colors[i3 + 1];
          const cb = this.colors[i3 + 2];
          const subCount = this.isMobile ? 7 : 11;
          for (let s = 0; s < subCount; s++) {
            const a = Math.random() * Math.PI * 2;
            const el = (Math.random() - 0.5) * Math.PI;
            const spd = 2.6 + Math.random() * 2.4;
            this._spawnParticle(
              px,
              py,
              pz,
              Math.cos(a) * Math.cos(el) * spd,
              Math.sin(el) * spd,
              Math.sin(a) * Math.cos(el) * spd,
              Math.min(1, cr + 0.25),
              Math.min(1, cg + 0.2),
              Math.min(1, cb + 0.15),
              0.92,
              0.75 + Math.random() * 0.45,
              0.94,
              -1.6,
              Math.random() * 18,
              0
            );
          }
        }
      }

      if (pRole === 3) {
        // Core detonation flash decays smoothly
        this.alphas[i] = Math.pow(1 - lifeRatio, 2.0) * 0.9;
        this.sizes[i] = this.baseSize[i] * (0.7 + lifeRatio * 0.85);
      } else {
        const fade = lifeRatio < 0.08
          ? lifeRatio / 0.08
          : Math.pow(1 - (lifeRatio - 0.08) / 0.92, 1.38);
        const shimmer = 0.72 + 0.28 * Math.sin(time * 16.0 + this.twinkle[i]);
        this.alphas[i] = fade * shimmer;
        this.sizes[i] = this.baseSize[i] * (1.0 - lifeRatio * 0.34);
      }
    }

    if (anyDirty) {
      const geom = this.points.geometry;
      geom.getAttribute('position').needsUpdate = true;
      geom.getAttribute('aColor').needsUpdate = true;
      geom.getAttribute('aSize').needsUpdate = true;
      geom.getAttribute('aAlpha').needsUpdate = true;
    }
  }
}
