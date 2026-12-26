import * as THREE from 'three';

const TREE_Y_MIN = -5.18;
const TREE_HEIGHT = 10.45;
const TREE_BASE_RADIUS = 3.68;

function seededRand(seed = 771225) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Ethereal flowing spiral starlight stream:
//   - In stardust themes (星河幻紫 / 玫瑰星云), reads as soft billowing starlight wisps + 3,200 sparkling beads
//   - In classic themes (经典金绿), keeps a luminous warm golden filament core + hugging fairy lights
export class SpiralRibbon {
  constructor(isMobile = false) {
    this.group = new THREE.Group();
    this.rand = seededRand(20261226);
    this._targetTubeStrength = 0.24;

    this._buildCurve();
    this._buildRibbonTubes();
    this._buildFairyBeads(isMobile ? 1600 : 3200);
  }

  _buildCurve() {
    const pts = [];
    const totalPts = 200;
    const turns = 5.65;

    for (let i = 0; i <= totalPts; i++) {
      const t = i / totalPts;
      const angle = t * turns * Math.PI * 2 - 0.6;

      const baseFlare = Math.exp(-t * 14.0) * 0.78;
      const coneR = Math.pow(1.0 - t, 1.04) * (TREE_BASE_RADIUS * 1.04) + 0.08 + baseFlare;
      const drapeWave = Math.sin(t * 28.0) * 0.068 * (1.0 - t * 0.6);
      const r = Math.max(0.06, coneR + drapeWave);

      const y = TREE_Y_MIN + 0.04 + Math.pow(t, 0.96) * TREE_HEIGHT + Math.sin(t * 24.0) * 0.045;
      pts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }

    this.curve = new THREE.CatmullRomCurve3(pts);
  }

  _buildRibbonTubes() {
    const tubularSegments = 280;
    const radialSegments = 8;

    const coreGeo = new THREE.TubeGeometry(this.curve, tubularSegments, 0.026, radialSegments, false);
    const auraGeo = new THREE.TubeGeometry(this.curve, tubularSegments, 0.165, radialSegments, false);

    this.ribbonUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
      uWeave: { value: 1.0 },
      uTubeStrength: { value: 0.24 },
      uCoreColor: { value: new THREE.Color('#fff9fc') },
      uGlowColor: { value: new THREE.Color('#e9b2f7') },
      uBrightness: { value: 1.0 },
    };

    const ribbonVert = /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `;

    this.coreMat = new THREE.ShaderMaterial({
      uniforms: this.ribbonUniforms,
      vertexShader: ribbonVert,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uWeave;
        uniform float uTubeStrength;
        uniform vec3 uCoreColor;
        uniform vec3 uGlowColor;
        uniform float uBrightness;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;

        void main() {
          if (vUv.x > uWeave) discard;
          float tipFlare = exp(-pow((uWeave - vUv.x) * 28.0, 2.0)) * step(uWeave, 0.995) * 0.85;
          float endFade = smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x);
          float pulse1 = 0.58 + 0.42 * sin(vUv.x * 34.0 - uTime * 3.2);
          float pulse2 = pow(max(0.0, sin(vUv.x * 10.0 - uTime * 2.0)), 4.0) * 0.72;
          float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
          float hotCore = pow(ndotv, 1.5);

          vec3 col = mix(uGlowColor, uCoreColor, clamp(hotCore * 0.65 + pulse2 * 0.4 + tipFlare, 0.0, 1.0));
          float baseAlpha = (0.45 + 0.38 * hotCore) * (pulse1 + pulse2 * 0.45) * uTubeStrength + tipFlare;
          float alpha = endFade * baseAlpha * uOpacity;
          gl_FragColor = vec4(col * (1.05 + pulse2 * 0.5 + tipFlare * 0.8) * uBrightness, clamp(alpha, 0.0, 0.95));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.auraMat = new THREE.ShaderMaterial({
      uniforms: this.ribbonUniforms,
      vertexShader: ribbonVert,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uWeave;
        uniform float uTubeStrength;
        uniform vec3 uGlowColor;
        uniform float uBrightness;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;

        void main() {
          if (vUv.x > uWeave) discard;
          float endFade = smoothstep(0.0, 0.045, vUv.x) * smoothstep(1.0, 0.955, vUv.x);
          float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
          float softFalloff = pow(ndotv, 2.4);
          float wave = 0.68 + 0.32 * sin(vUv.x * 24.0 - uTime * 2.6);
          float alpha = endFade * softFalloff * wave * (0.14 + 0.2 * uTubeStrength) * uOpacity;
          gl_FragColor = vec4(uGlowColor * 1.05 * uBrightness, clamp(alpha, 0.0, 0.52));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
    this.group.add(this.auraMesh, this.coreMesh);
  }

  _buildFairyBeads(count) {
    // 3,200 sparkling starlight dust beads & wispy outer flecks swirling around the spiral
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const progress = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const isBaseSweep = i < count * 0.22;
      const t = isBaseSweep
        ? (i / (count * 0.22)) * 0.18
        : (i - count * 0.22) / (count * 0.78);
      const p = this.curve.getPoint(THREE.MathUtils.clamp(t, 0, 1));
      const isOuterWisp = i % 3 === 0;
      const spread = isBaseSweep
        ? (isOuterWisp ? 0.55 : 0.22)
        : (isOuterWisp ? 0.36 : 0.12);
      const i3 = i * 3;
      positions[i3] = p.x + (this.rand() - 0.5) * spread;
      positions[i3 + 1] = p.y + (this.rand() - 0.5) * spread * 0.85;
      positions[i3 + 2] = p.z + (this.rand() - 0.5) * spread;

      const isSparkBulb = i % 7 === 0;
      sizes[i] = isSparkBulb ? 1.2 + this.rand() * 1.05 : 0.42 + this.rand() * 0.72;
      phases[i] = this.rand() * Math.PI * 2;
      progress[i] = t;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aProg', new THREE.BufferAttribute(progress, 1));

    this.beadUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uOpacity: { value: 1.0 },
      uWeave: { value: 1.0 },
      uColorA: { value: new THREE.Color('#fff9fc') },
      uColorB: { value: new THREE.Color('#e9b2f7') },
      uBrightness: { value: 1.0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.beadUniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute float aProg;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uOpacity;
        uniform float uWeave;
        varying float vTwinkle;
        varying float vMix;
        varying float vAlpha;

        void main() {
          if (aProg > uWeave) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vAlpha = 0.0;
            return;
          }
          vec3 p = position;
          p.y += sin(uTime * 1.6 + aPhase * 6.0) * 0.035;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;

          float tw = 0.45 + 0.55 * sin(uTime * 3.4 + aPhase * 5.5);
          float climb = pow(max(0.0, sin(aProg * 20.0 - uTime * 3.0)), 4.0);
          float sz = aSize * (0.85 + climb * 0.5) * uPixelRatio * (52.0 / max(2.2, -mv.z));
          gl_PointSize = clamp(sz, 1.2, 16.0);

          vTwinkle = tw + climb * 0.6;
          vMix = fract(aPhase * 1.73);
          vAlpha = uOpacity * (0.38 + 0.32 * tw + climb * 0.28);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uBrightness;
        varying float vTwinkle;
        varying float vMix;
        varying float vAlpha;

        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;

          vec2 p = abs(uv);
          float core = exp(-r * r * 48.0);
          float halo = exp(-r * r * 14.0) * 0.28;
          float crossRay = (exp(-p.y * 46.0) * exp(-p.x * 6.5) + exp(-p.x * 46.0) * exp(-p.y * 6.5)) * 0.34;

          vec3 col = mix(uColorB, uColorA, clamp(vMix * 0.45 + core * 0.65, 0.0, 1.0));
          float shape = clamp(core + halo + crossRay, 0.0, 1.2);
          gl_FragColor = vec4(col * (0.95 + 0.22 * vTwinkle) * uBrightness, clamp(shape * vAlpha * 0.74, 0.0, 0.9));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.beadsPoints = new THREE.Points(geom, mat);
    this.beadsPoints.frustumCulled = false;
    this.group.add(this.beadsPoints);
  }

  setTheme(theme) {
    this.ribbonUniforms.uCoreColor.value.set(theme.ribbonCore || '#fff9fc');
    this.ribbonUniforms.uGlowColor.value.set(theme.ribbonGlow || theme.garlandPrimary);
    this.beadUniforms.uColorA.value.set(theme.ribbonCore || '#fff9fc');
    this.beadUniforms.uColorB.value.set(theme.ribbonGlow || theme.garlandSecondary);
    this._targetTubeStrength = theme.style === 'stardust' ? 0.22 : 0.92;
  }

  setPixelRatio(pr) {
    this.beadUniforms.uPixelRatio.value = pr;
  }

  update(time, weights, settings, weaveProgress = 1.0) {
    const vis = THREE.MathUtils.smoothstep(weights.x, 0.22, 0.94);
    this.group.visible = vis > 0.005 && weaveProgress > 0.005;
    if (!this.group.visible) return;

    this.ribbonUniforms.uTime.value = time;
    this.ribbonUniforms.uOpacity.value = vis;
    this.ribbonUniforms.uWeave.value = weaveProgress;
    this.ribbonUniforms.uTubeStrength.value = THREE.MathUtils.lerp(
      this.ribbonUniforms.uTubeStrength.value,
      this._targetTubeStrength,
      0.08
    );
    this.ribbonUniforms.uBrightness.value = Math.min(1.5, settings.treeBrightness * 0.98);

    this.beadUniforms.uTime.value = time;
    this.beadUniforms.uOpacity.value = vis;
    this.beadUniforms.uWeave.value = weaveProgress;
    this.beadUniforms.uBrightness.value = Math.min(1.55, settings.treeBrightness * 1.02);

    const s = 0.88 + 0.12 * vis;
    this.group.scale.set(s, 1, s);
  }
}
