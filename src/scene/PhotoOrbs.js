import * as THREE from 'three';

function createCircularOrbTexture(imageSource) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const r = size * 0.43;

  const aura = ctx.createRadialGradient(cx, cx, r * 0.82, cx, cx, cx);
  aura.addColorStop(0, 'rgba(255, 224, 140, 0.55)');
  aura.addColorStop(0.55, 'rgba(244, 196, 98, 0.22)');
  aura.addColorStop(1, 'rgba(244, 196, 98, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cx, r, 0, Math.PI * 2);
  ctx.clip();

  const sw = imageSource.naturalWidth || imageSource.width || size;
  const sh = imageSource.naturalHeight || imageSource.height || size;
  const minDim = Math.min(sw, sh);
  const sx = (sw - minDim) / 2;
  const sy = (sh - minDim) / 2;
  ctx.drawImage(imageSource, sx, sy, minDim, minDim, cx - r, cx - r, r * 2, r * 2);

  const shade = ctx.createRadialGradient(cx - r * 0.28, cx - r * 0.3, r * 0.08, cx, cx, r);
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  shade.addColorStop(0.42, 'rgba(255, 255, 255, 0)');
  shade.addColorStop(0.84, 'rgba(18, 12, 6, 0.14)');
  shade.addColorStop(1, 'rgba(255, 220, 130, 0.42)');
  ctx.fillStyle = shade;
  ctx.fillRect(cx - r, cx - r, r * 2, r * 2);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.36, cx - r * 0.4, r * 0.26, r * 0.11, -0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const rimGrad = ctx.createLinearGradient(cx - r, cx - r, cx + r, cx + r);
  rimGrad.addColorStop(0, '#fff3c4');
  rimGrad.addColorStop(0.35, '#e8c26b');
  rimGrad.addColorStop(0.7, '#9e7427');
  rimGrad.addColorStop(1, '#f7dd94');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cx, r, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Delicate warm-backlit Polaroid instant photo card (matches luxury gallery aesthetic)
function createPolaroidTexture(imageSource, title = '') {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Warm soft golden backlight aura
  const aura = ctx.createRadialGradient(size * 0.5, size * 0.5, 40, size * 0.5, size * 0.5, size * 0.5);
  aura.addColorStop(0, 'rgba(255, 232, 180, 0.52)');
  aura.addColorStop(0.58, 'rgba(246, 206, 152, 0.16)');
  aura.addColorStop(1, 'rgba(246, 206, 152, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, size, size);

  const fx = 38;
  const fy = 22;
  const fw = 180;
  const fh = 212;

  ctx.save();
  ctx.shadowColor = 'rgba(255, 224, 165, 0.48)';
  ctx.shadowBlur = 16;
  const paperGrad = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
  paperGrad.addColorStop(0, '#fffdf8');
  paperGrad.addColorStop(0.62, '#f9f1e2');
  paperGrad.addColorStop(1, '#eee2c9');
  ctx.fillStyle = paperGrad;
  ctx.beginPath();
  ctx.roundRect(fx, fy, fw, fh, 7);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(232, 202, 134, 0.76)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(fx, fy, fw, fh, 7);
  ctx.stroke();

  const px = fx + 12;
  const py = fy + 12;
  const ps = fw - 24;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, ps, ps, 3);
  ctx.clip();

  const sw = imageSource.naturalWidth || imageSource.width || size;
  const sh = imageSource.naturalHeight || imageSource.height || size;
  const minDim = Math.min(sw, sh);
  const sx = (sw - minDim) / 2;
  const sy = (sh - minDim) / 2;
  ctx.drawImage(imageSource, sx, sy, minDim, minDim, px, py, ps, ps);
  ctx.restore();

  ctx.strokeStyle = 'rgba(40, 28, 14, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px, py, ps, ps);

  if (title) {
    ctx.fillStyle = 'rgba(72, 56, 38, 0.82)';
    ctx.font = '500 13px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title.slice(0, 10), size / 2, fy + fh - 19);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Curated artistic placement for the 5 featured Polaroids on the gathered tree (gracefully staggered!)
const CURATED_TREE_SPOTS = [
  { h: 0.74, a: 1.45, tilt: -0.06 },
  { h: 0.56, a: 2.38, tilt: 0.08 },
  { h: 0.44, a: 0.68, tilt: -0.07 },
  { h: 0.3, a: 1.92, tilt: 0.06 },
  { h: 0.62, a: 4.55, tilt: -0.05 },
];

export class PhotoOrbs {
  constructor() {
    this.group = new THREE.Group();
    this.orbGroup = new THREE.Group();
    this.group.add(this.orbGroup);

    this.orbs = [];
    this.pickables = [];
    this.hoveredIndex = -1;
    this.focusedIndex = -1;
    this.photoStyle = 'polaroid';
    this._tmpPos = new THREE.Vector3();

    this._buildTetherSystem();
  }

  _buildTetherSystem() {
    const count = 90;
    const positions = new Float32Array(count * 3);
    const prog = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      prog[i] = i / (count - 1);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aProg', new THREE.BufferAttribute(prog, 1));

    this.tetherUniforms = {
      uHead: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.tetherUniforms,
      vertexShader: /* glsl */ `
        attribute float aProg;
        uniform float uHead;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float trail = smoothstep(uHead - 0.55, uHead, aProg) * step(aProg, uHead + 0.04);
          float tip = exp(-pow((aProg - uHead) * 14.0, 2.0));
          gl_PointSize = clamp((0.65 + tip * 1.45) * uPixelRatio * (150.0 / max(2.0, -mv.z)), 2.0, 34.0);
          vAlpha = max(trail * 0.85, tip * 1.25);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          if (vAlpha * uOpacity <= 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;
          float core = exp(-r * r * 24.0);
          float halo = exp(-r * r * 7.5) * 0.55;
          vec3 col = mix(vec3(1.0, 0.86, 0.52), vec3(1.0, 0.99, 0.95), core);
          gl_FragColor = vec4(col, (core + halo) * vAlpha * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.tetherPoints = new THREE.Points(geom, mat);
    this.tetherPoints.frustumCulled = false;
    this.tetherPoints.visible = false;
    this.group.add(this.tetherPoints);

    this.tetherState = {
      active: false,
      elapsed: 0,
      duration: 0.95,
      start: new THREE.Vector3(),
      ctrl: new THREE.Vector3(),
      targetIndex: -1,
    };
  }

  setPhotoStyle(style) {
    const next = style === 'orb' ? 'orb' : 'polaroid';
    if (this.photoStyle === next) return;
    this.photoStyle = next;
    for (const orb of this.orbs) {
      const tex = next === 'polaroid' ? orb.polaroidTex : orb.orbTex;
      if (tex) {
        orb.sprite.material.map = tex;
        orb.sprite.material.rotation = next === 'polaroid' ? orb.tilt : 0;
        orb.sprite.material.needsUpdate = true;
      }
    }
  }

  setPhotos(photos) {
    for (const orb of this.orbs) {
      if (orb.orbTex) orb.orbTex.dispose();
      if (orb.polaroidTex) orb.polaroidTex.dispose();
      orb.sprite.material.dispose();
      this.orbGroup.remove(orb.sprite);
    }
    this.orbs = [];
    this.pickables = [];

    const total = photos.length;
    if (total === 0) return;

    photos.forEach((photo, idx) => {
      const curated = CURATED_TREE_SPOTS[idx];
      const tilt = curated ? curated.tilt : ((idx % 5) - 2) * 0.055;
      const mat = new THREE.SpriteMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1.0,
        depthWrite: false,
        toneMapped: false,
        rotation: this.photoStyle === 'polaroid' ? tilt : 0,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.userData.photoIndex = idx;
      sprite.renderOrder = 14;

      // 1) Tree position: first 5 use artfully curated gallery spots nestled cleanly on the outer cone
      const hRatio = curated ? curated.h : 0.16 + ((idx + 0.5) / Math.max(1, total)) * 0.66;
      const treeAngle = curated ? curated.a : idx * 2.39996 + 0.72;
      const coneR = Math.pow(1.0 - hRatio, 1.03) * 3.82 + 0.46;
      const treePos = new THREE.Vector3(
        Math.cos(treeAngle) * coneR,
        -4.85 + hRatio * 9.8,
        Math.sin(treeAngle) * coneR
      );

      // 2) Scatter position (all photos bloom across the cosmos!)
      const phi = Math.acos(1 - (2 * (idx + 0.5)) / total);
      const theta = Math.PI * (1 + Math.sqrt(5)) * idx;
      const sRad = 6.2 + (idx % 3) * 2.25;
      const scatterPos = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * sRad * 1.38,
        Math.cos(phi) * sRad * 0.72 + 0.35,
        Math.sin(phi) * Math.sin(theta) * sRad * 0.82
      );

      // 3) Snow Carousel Ring
      const ringA = (idx / total) * Math.PI * 2;
      const ringR = 5.65;
      const snowPos = new THREE.Vector3(
        Math.cos(ringA) * ringR,
        Math.sin(ringA * 2) * 0.75 + 0.25,
        Math.sin(ringA) * ringR
      );

      // 4) Heart Orbit
      const ht = (idx / total) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(ht), 3) * 0.34;
      const hy =
        (13 * Math.cos(ht) - 5 * Math.cos(2 * ht) - 2 * Math.cos(3 * ht) - Math.cos(4 * ht)) *
          0.34 +
        0.65;
      const heartPos = new THREE.Vector3(hx, hy, Math.sin(ht * 2) * 1.45);

      const orbEntry = {
        index: idx,
        photo,
        sprite,
        orbTex: null,
        polaroidTex: null,
        tilt,
        treePos,
        scatterPos,
        snowPos,
        heartPos,
        phase: idx * 0.91,
        baseScale: 0.62 + (idx % 3) * 0.04,
        currentScale: 0.001,
      };

      sprite.position.copy(treePos);
      sprite.scale.setScalar(orbEntry.baseScale);
      this.orbGroup.add(sprite);
      this.orbs.push(orbEntry);
      this.pickables.push(sprite);

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!this.orbs.includes(orbEntry)) return;
        orbEntry.orbTex = createCircularOrbTexture(img);
        orbEntry.polaroidTex = createPolaroidTexture(img, photo.title);
        mat.map = this.photoStyle === 'polaroid' ? orbEntry.polaroidTex : orbEntry.orbTex;
        mat.rotation = this.photoStyle === 'polaroid' ? orbEntry.tilt : 0;
        mat.needsUpdate = true;
      };
      img.src = photo.url;
    });
  }

  fireTether(orbIndex, startWorldPos) {
    if (orbIndex < 0 || orbIndex >= this.orbs.length) return;
    const endPos = this.orbs[orbIndex].sprite.position;
    this.tetherState.active = true;
    this.tetherState.elapsed = 0;
    this.tetherState.targetIndex = orbIndex;
    this.tetherState.start.copy(startWorldPos);

    this.tetherState.ctrl.copy(startWorldPos).add(endPos).multiplyScalar(0.5);
    this.tetherState.ctrl.y += 2.6;
    this.tetherPoints.visible = true;
  }

  getClosestVisibleOrbIndex(camera) {
    if (this.orbs.length === 0) return -1;
    let bestIdx = 0;
    let bestScore = Infinity;
    const proj = new THREE.Vector3();
    const worldPos = new THREE.Vector3();

    for (let i = 0; i < this.orbs.length; i++) {
      if (!this.orbs[i].sprite.visible) continue;
      this.orbs[i].sprite.getWorldPosition(worldPos);
      proj.copy(worldPos).project(camera);
      const screenDist = Math.hypot(proj.x, proj.y);
      const depthBias = proj.z * 0.35;
      const score = screenDist + depthBias;
      if (proj.z < 1 && score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  setPixelRatio(pr) {
    this.tetherUniforms.uPixelRatio.value = pr;
  }

  update(time, dt, weights, settings, decorReveal = 1.0) {
    this.orbGroup.visible = settings.showPhotoOrbs && decorReveal > 0.01;
    if (!this.orbGroup.visible) {
      this.tetherPoints.visible = false;
      return;
    }

    if (settings.photoStyle && settings.photoStyle !== this.photoStyle) {
      this.setPhotoStyle(settings.photoStyle);
    }

    const limit = Number(settings.treePhotoLimit ?? 5);
    const nonTreeWeight = 1.0 - weights.x; // Scatter / SnowRing / Heart smoothly reveal ALL 16 photos!
    const styleScale = this.photoStyle === 'polaroid' ? 1.18 : 0.96;
    const scatterScaleBoost = 1.0 + weights.y * 0.72 + weights.z * 0.45 + weights.w * 0.18;

    for (let i = 0; i < this.orbs.length; i++) {
      const orb = this.orbs[i];
      this._tmpPos
        .set(0, 0, 0)
        .addScaledVector(orb.treePos, weights.x)
        .addScaledVector(orb.scatterPos, weights.y)
        .addScaledVector(orb.snowPos, weights.z)
        .addScaledVector(orb.heartPos, weights.w);

      const bob = 0.07 + weights.y * 0.22 + weights.z * 0.12;
      this._tmpPos.y += Math.sin(time * 1.15 + orb.phase) * bob;
      this._tmpPos.x += Math.cos(time * 0.8 + orb.phase) * bob * 0.45;
      orb.sprite.position.copy(this._tmpPos);

      // In gathered tree mode, gracefully show only the curated top N photos (default 5)
      // while expanding to ALL photos in scatter / snowRing / heart modes!
      const treeSlotVis = limit <= 0 || i < limit ? 1.0 : THREE.MathUtils.smoothstep(nonTreeWeight, 0.12, 0.55);
      const isActive = i === this.hoveredIndex || i === this.focusedIndex;
      const targetScale =
        orb.baseScale * styleScale * scatterScaleBoost * decorReveal * treeSlotVis * (isActive ? 1.32 : 1.0);

      orb.currentScale = THREE.MathUtils.lerp(orb.currentScale, targetScale, Math.min(1, dt * 10));
      orb.sprite.visible = orb.currentScale > 0.03;
      orb.sprite.scale.setScalar(Math.max(0.0001, orb.currentScale));
    }

    if (this.tetherState.active) {
      this.tetherState.elapsed += dt;
      const p = this.tetherState.elapsed / this.tetherState.duration;
      if (p >= 1 || this.tetherState.targetIndex < 0 || !this.orbs[this.tetherState.targetIndex]) {
        this.tetherState.active = false;
        this.tetherPoints.visible = false;
        this.tetherUniforms.uOpacity.value = 0;
      } else {
        const endWorld = new THREE.Vector3();
        this.orbs[this.tetherState.targetIndex].sprite.getWorldPosition(endWorld);
        this.group.worldToLocal(endWorld);

        const posAttr = this.tetherPoints.geometry.getAttribute('position');
        const arr = posAttr.array;
        const count = posAttr.count;
        const s = this.tetherState.start;
        const c = this.tetherState.ctrl;

        for (let i = 0; i < count; i++) {
          const t = i / (count - 1);
          const inv = 1 - t;
          const x = inv * inv * s.x + 2 * inv * t * c.x + t * t * endWorld.x;
          const y = inv * inv * s.y + 2 * inv * t * c.y + t * t * endWorld.y;
          const z = inv * inv * s.z + 2 * inv * t * c.z + t * t * endWorld.z;
          const jitter = Math.sin(t * 22 + time * 12) * 0.08 * Math.sin(t * Math.PI);
          arr[i * 3] = x + jitter;
          arr[i * 3 + 1] = y + jitter * 0.6;
          arr[i * 3 + 2] = z;
        }
        posAttr.needsUpdate = true;

        this.tetherUniforms.uHead.value = Math.min(1.05, p * 1.45);
        this.tetherUniforms.uOpacity.value = p < 0.7 ? 1.0 : Math.max(0, 1.0 - (p - 0.7) / 0.3);
      }
    }
  }
}
