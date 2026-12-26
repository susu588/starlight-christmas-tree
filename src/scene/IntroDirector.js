import * as THREE from 'three';

export const NOEL_CODE_LINES = [
  { at: 0.1, text: '// Aurora on ice', cls: 'tok-comment' },
  { at: 0.35, text: 'const tree = new Pine();', cls: 'tok-code' },
  { at: 0.7, text: '', cls: 'tok-blank' },
  { at: 0.85, text: 'const light = ice.spark();', cls: 'tok-code' },
  { at: 1.25, text: 'await light.traceLove();', cls: 'tok-call' },
  { at: 2.65, text: 'const dust = light.burst();', cls: 'tok-call' },
  { at: 3.95, text: 'dust.unfold(aurora);', cls: 'tok-call' },
  { at: 5.55, text: 'tree.gather(dust);', cls: 'tok-call' },
  { at: 6.05, text: 'await tree.weave();', cls: 'tok-call' },
  { at: 7.35, text: '', cls: 'tok-blank' },
  { at: 7.55, text: 'tree.tip = star(dust);', cls: 'tok-star' },
  { at: 7.95, text: 'sky.bloom(tree.tip);', cls: 'tok-call' },
  { at: 8.35, text: 'write("Merry Christmas");', cls: 'tok-string' },
];

function createCometGlowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;

  const g = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(220,248,255,0.92)');
  g.addColorStop(0.45, 'rgba(130,210,255,0.34)');
  g.addColorStop(1, 'rgba(120,190,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const drawRay = (angle, len, w) => {
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(angle);
    const rg = ctx.createLinearGradient(-len, 0, len, 0);
    rg.addColorStop(0, 'rgba(255,255,255,0)');
    rg.addColorStop(0.5, 'rgba(255,255,255,0.92)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(-len, -w / 2, len * 2, w);
    ctx.restore();
  };
  drawRay(0, cx * 0.96, 3.5);
  drawRay(Math.PI / 2, cx * 0.96, 3.5);
  drawRay(Math.PI / 4, cx * 0.56, 2);
  drawRay(-Math.PI / 4, cx * 0.56, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class IntroDirector {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.group = new THREE.Group();

    this.active = false;
    this.elapsed = 0;
    this.duration = 9.6;
    this._milestones = new Set();

    this.state = {
      introActive: false,
      particleMorphPhase: 0,
      particleVisibility: 1,
      treeDecorReveal: 1,
      weaveProgress: 1,
      starReveal: 1,
      merryReveal: 1,
      codeLinesVisible: 0,
    };

    this._buildHeartTracer();
    this._buildBurstFlash();
    this._buildShockwaveBurst();
    this._buildWeaveComet();
  }

  _buildHeartTracer() {
    const pts = [];
    const entryCount = 45;
    for (let i = 0; i < entryCount; i++) {
      const t = i / entryCount;
      const ease = t * t * (3 - 2 * t);
      const x = Math.sin(t * Math.PI) * -2.2 * (1 - t * 0.4);
      const y = THREE.MathUtils.lerp(-5.1, 2.25, ease);
      const z = (1 - t) * 1.4;
      pts.push(new THREE.Vector3(x, y, z));
    }

    const heartCount = 260;
    const scale = 0.26;
    for (let i = 0; i <= heartCount; i++) {
      const a = (i / heartCount) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(a), 3) * scale;
      const hy =
        (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * scale + 0.95;
      pts.push(new THREE.Vector3(hx, hy, Math.sin(a * 2) * 0.25));
    }

    this.heartCurve = new THREE.CatmullRomCurve3(pts);

    const sampleCount = 720;
    const positions = new Float32Array(sampleCount * 3);
    const prog = new Float32Array(sampleCount);
    const sizes = new Float32Array(sampleCount);

    for (let i = 0; i < sampleCount; i++) {
      const t = i / (sampleCount - 1);
      const p = this.heartCurve.getPoint(t);
      const i3 = i * 3;
      const jitter = t < 0.16 ? 0.16 : 0.1;
      positions[i3] = p.x + (Math.random() - 0.5) * jitter;
      positions[i3 + 1] = p.y + (Math.random() - 0.5) * jitter;
      positions[i3 + 2] = p.z + (Math.random() - 0.5) * jitter;
      prog[i] = t;
      sizes[i] = 0.72 + Math.random() * 0.95;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aProg', new THREE.BufferAttribute(prog, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.heartUniforms = {
      uHead: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.heartUniforms,
      vertexShader: /* glsl */ `
        attribute float aProg;
        attribute float aSize;
        uniform float uHead;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vProg;

        void main() {
          if (aProg > uHead) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vAlpha = 0.0;
            return;
          }
          float stemFade = aProg < 0.16 ? smoothstep(0.55, 0.18, uHead) : 1.0;
          float headBoost = exp(-pow((uHead - aProg) * 16.0, 2.0));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((aSize + headBoost * 1.55) * uPixelRatio * (98.0 / max(2.5, -mv.z)), 1.6, 30.0);
          vAlpha = stemFade * (0.76 + headBoost * 0.55);
          vProg = aProg;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vAlpha;
        varying float vProg;
        void main() {
          if (vAlpha * uOpacity <= 0.005) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;
          float core = exp(-r * r * 36.0);
          float halo = exp(-r * r * 9.5) * 0.48;
          vec3 col = mix(vec3(0.78, 0.68, 1.0), vec3(0.66, 0.95, 1.0), vProg);
          col = mix(col, vec3(1.0, 0.99, 0.96), core * 0.72);
          gl_FragColor = vec4(col, clamp((core + halo) * vAlpha * uOpacity, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.heartPoints = new THREE.Points(geom, mat);
    this.heartPoints.frustumCulled = false;
    this.group.add(this.heartPoints);

    this.cometTex = createCometGlowTexture();
    this.heartCometMat = new THREE.SpriteMaterial({
      map: this.cometTex,
      color: '#e8faff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.heartComet = new THREE.Sprite(this.heartCometMat);
    this.heartComet.scale.set(2.9, 2.9, 1);
    this.group.add(this.heartComet);
  }

  _buildBurstFlash() {
    this.burstMat = new THREE.SpriteMaterial({
      map: this.cometTex,
      color: '#fff4d2',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.burstSprite = new THREE.Sprite(this.burstMat);
    this.burstSprite.position.set(0, 0.85, 0.2);
    this.burstSprite.scale.set(0.1, 0.1, 1);
    this.group.add(this.burstSprite);
  }

  _buildShockwaveBurst() {
    // True 3D radial supernova shockwave particle burst during light.burst()!
    const count = 1200;
    const positions = new Float32Array(count * 3);
    const dirs = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const slots = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const isRing = i < count * 0.35;
      const dx = isRing ? Math.cos(theta) : Math.sin(phi) * Math.cos(theta);
      const dy = isRing ? Math.sin(theta) * 0.88 : Math.cos(phi);
      const dz = isRing ? (Math.random() - 0.5) * 0.35 : Math.sin(phi) * Math.sin(theta);

      positions[i3] = 0;
      positions[i3 + 1] = 0.85;
      positions[i3 + 2] = 0.1;

      dirs[i3] = dx;
      dirs[i3 + 1] = dy;
      dirs[i3 + 2] = dz;

      speeds[i] = isRing ? 7.5 + Math.random() * 4.5 : 3.5 + Math.random() * 8.5;
      sizes[i] = 0.75 + Math.random() * 1.25;
      slots[i] = Math.random();
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
    geom.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aSlot', new THREE.BufferAttribute(slots, 1));

    this.shockUniforms = {
      uProg: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.shockUniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aDir;
        attribute float aSpeed;
        attribute float aSize;
        attribute float aSlot;
        uniform float uProg;
        uniform float uPixelRatio;
        varying float vSlot;
        varying float vAlpha;

        void main() {
          float ease = 1.0 - pow(1.0 - clamp(uProg, 0.0, 1.0), 2.6);
          vec3 p = position + aDir * (aSpeed * ease);
          p.y -= uProg * uProg * 0.9;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * (1.2 - uProg * 0.5) * uPixelRatio * (112.0 / max(2.4, -mv.z)), 1.4, 28.0);
          vSlot = aSlot;
          vAlpha = smoothstep(0.0, 0.08, uProg) * pow(1.0 - clamp(uProg, 0.0, 1.0), 1.35);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vSlot;
        varying float vAlpha;
        void main() {
          if (vAlpha * uOpacity <= 0.005) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;
          float core = exp(-r * r * 36.0);
          float halo = exp(-r * r * 10.0) * 0.5;
          vec3 col = vSlot < 0.35 ? vec3(1.0, 0.94, 0.72) : (vSlot < 0.7 ? vec3(0.92, 0.68, 1.0) : vec3(0.56, 0.92, 1.0));
          col = mix(col, vec3(1.0), core * 0.7);
          gl_FragColor = vec4(col * 1.15, clamp((core + halo) * vAlpha * uOpacity, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.shockPoints = new THREE.Points(geom, mat);
    this.shockPoints.frustumCulled = false;
    this.group.add(this.shockPoints);
  }

  _buildWeaveComet() {
    this.weaveCometMat = new THREE.SpriteMaterial({
      map: this.cometTex,
      color: '#fff6d0',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.weaveComet = new THREE.Sprite(this.weaveCometMat);
    this.weaveComet.scale.set(2.5, 2.5, 1);
    this.group.add(this.weaveComet);
  }

  start() {
    this.active = true;
    this.elapsed = 0;
    this._milestones.clear();
    this.group.visible = true;
    this.shockUniforms.uOpacity.value = 0;
    this.shockUniforms.uProg.value = 0;
    this.state.introActive = true;
    this.state.particleMorphPhase = 0;
    this.state.particleVisibility = 0;
    this.state.treeDecorReveal = 0;
    this.state.weaveProgress = 0;
    this.state.starReveal = 0;
    this.state.merryReveal = 0;
    this.state.codeLinesVisible = 0;

    this.callbacks.onIntroStart?.();
  }

  skip() {
    if (!this.active) return;
    this.active = false;
    this.group.visible = false;
    this.heartCometMat.opacity = 0;
    this.burstMat.opacity = 0;
    this.weaveCometMat.opacity = 0;
    this.shockUniforms.uOpacity.value = 0;

    this.state.introActive = false;
    this.state.particleMorphPhase = 2;
    this.state.particleVisibility = 1;
    this.state.treeDecorReveal = 1;
    this.state.weaveProgress = 1;
    this.state.starReveal = 1;
    this.state.merryReveal = 1;
    this.state.codeLinesVisible = NOEL_CODE_LINES.length;

    this.callbacks.onIntroComplete?.(true);
  }

  setPixelRatio(pr) {
    this.heartUniforms.uPixelRatio.value = pr;
    this.shockUniforms.uPixelRatio.value = pr;
  }

  _fireOnce(key, fn) {
    if (this._milestones.has(key)) return;
    this._milestones.add(key);
    fn();
  }

  update(dt, spiralCurve) {
    if (!this.active) return this.state;

    this.elapsed += dt;
    const t = this.elapsed;

    let lines = 0;
    for (let i = 0; i < NOEL_CODE_LINES.length; i++) {
      if (t >= NOEL_CODE_LINES[i].at) lines = i + 1;
    }
    if (lines !== this.state.codeLinesVisible) {
      this.state.codeLinesVisible = lines;
      this.callbacks.onCodeLines?.(lines);
    }

    if (t < 2.65) {
      const p = THREE.MathUtils.clamp(t / 2.55, 0, 1);
      const ease = p < 0.2 ? p * 1.1 : 0.22 + (p - 0.2) * 0.975;
      const head = Math.min(1, ease);
      this.heartUniforms.uHead.value = head;
      this.heartUniforms.uOpacity.value = 1.0;

      const cometPos = this.heartCurve.getPoint(head);
      this.heartComet.position.copy(cometPos);
      this.heartCometMat.opacity = 0.95;
      const s = 2.5 + Math.sin(t * 14) * 0.35;
      this.heartComet.scale.set(s, s, 1);

      this.burstMat.opacity = 0;
      this.shockUniforms.uOpacity.value = 0;
      this.weaveCometMat.opacity = 0;

      this.state.particleVisibility = 0;
      this.state.particleMorphPhase = 0;
      this.state.treeDecorReveal = 0;
      this.state.weaveProgress = 0;
      this.state.starReveal = 0;
      this.state.merryReveal = 0;

      if (t >= 0.85) this._fireOnce('fw_open', () => this.callbacks.onMilestone?.('opening'));
    } else if (t < 3.95) {
      const p = (t - 2.65) / 1.3;
      this.heartUniforms.uHead.value = 1.0;
      this.heartUniforms.uOpacity.value = Math.max(0, 1.0 - p * 1.65);
      this.heartCometMat.opacity = Math.max(0, 1.0 - p * 3.0);

      const flashCurve = p < 0.24 ? p / 0.24 : Math.pow(1 - (p - 0.24) / 0.76, 1.6);
      const burstScale = 1.8 + flashCurve * 10.5;
      this.burstSprite.scale.set(burstScale, burstScale, 1);
      this.burstMat.opacity = flashCurve * 0.95;

      // 3D radial shockwave particles burst out cleanly!
      this.shockUniforms.uProg.value = p * 0.82;
      this.shockUniforms.uOpacity.value = 1.0;

      this.state.particleVisibility = THREE.MathUtils.smoothstep(p, 0.1, 0.75);
      this.state.particleMorphPhase = p * 0.42;
      this.state.treeDecorReveal = 0;
      this.state.weaveProgress = 0;
      this.state.starReveal = 0;
    } else if (t < 5.55) {
      const p = (t - 3.95) / 1.6;
      this.heartUniforms.uOpacity.value = 0;
      this.heartCometMat.opacity = 0;
      this.burstMat.opacity = Math.max(0, (1 - p * 2.5) * 0.3);

      this.shockUniforms.uProg.value = Math.min(1.0, 0.82 + p * 0.35);
      this.shockUniforms.uOpacity.value = Math.max(0, 1.0 - p * 1.8);

      this.state.particleVisibility = 1;
      this.state.particleMorphPhase = 0.42 + (1 - Math.pow(1 - p, 2.2)) * 0.58;
      this.state.treeDecorReveal = 0;
      this.state.weaveProgress = 0;
      this.state.starReveal = 0;

      if (t >= 4.4) this._fireOnce('fw_wings', () => this.callbacks.onMilestone?.('wings'));
    } else if (t < 7.55) {
      const p = (t - 5.55) / 2.0;
      this.burstMat.opacity = 0;
      this.shockUniforms.uOpacity.value = 0;
      this.state.particleVisibility = 1;

      const gatherEase = p < 0.65 ? Math.pow(p / 0.65, 1.15) : 1.0;
      this.state.particleMorphPhase = 1.0 + gatherEase;
      this.state.treeDecorReveal = THREE.MathUtils.smoothstep(p, 0.28, 0.95);

      const weaveP = THREE.MathUtils.clamp((p - 0.14) / 0.86, 0, 1);
      const weaveEase = weaveP * weaveP * (3 - 2 * weaveP);
      this.state.weaveProgress = weaveEase;

      if (spiralCurve && weaveEase > 0.005 && weaveEase < 0.995) {
        const tip = spiralCurve.getPoint(weaveEase);
        this.weaveComet.position.copy(tip);
        this.weaveCometMat.opacity = 0.95;
        const cs = 2.3 + Math.sin(t * 16) * 0.32;
        this.weaveComet.scale.set(cs, cs, 1);
      } else {
        this.weaveCometMat.opacity = 0;
      }

      this.state.starReveal = THREE.MathUtils.smoothstep(weaveEase, 0.9, 1.0);
    } else {
      const p = Math.min(1, (t - 7.55) / 2.05);
      this.weaveCometMat.opacity = Math.max(0, 1 - p * 4);
      this.state.particleVisibility = 1;
      this.state.particleMorphPhase = 2.0;
      this.state.treeDecorReveal = 1.0;
      this.state.weaveProgress = 1.0;
      this.state.starReveal = 1.0;
      this.state.merryReveal = THREE.MathUtils.smoothstep(p, 0.18, 0.92);

      this._fireOnce('fw_climax', () => this.callbacks.onMilestone?.('climax'));
      if (t >= 8.35) this._fireOnce('fw_gift', () => this.callbacks.onMilestone?.('gift'));
      if (t >= 9.0) this._fireOnce('fw_text', () => this.callbacks.onMilestone?.('text'));

      if (t >= this.duration) {
        this.active = false;
        this.group.visible = false;
        this.state.introActive = false;
        this.callbacks.onIntroComplete?.(false);
      }
    }

    return this.state;
  }
}
