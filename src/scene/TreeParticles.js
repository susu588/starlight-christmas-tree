import * as THREE from 'three';

const TREE_HEIGHT = 10.55;
const TREE_Y_MIN = -5.2;
const TREE_BASE_RADIUS = 3.68;

function seededRand(seed = 42) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPosTree;
  attribute vec3 aPosScatter;
  attribute vec3 aPosSnow;
  attribute vec3 aPosHeart;
  attribute vec3 aPosWings;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSeed;
  attribute float aKind;
  attribute float aHeightRatio;
  attribute float aColorSlot;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec4 uWeights; // x: tree, y: scatter, z: snowRing, w: heart
  uniform float uDensity;
  uniform float uTreeBrightness;
  uniform float uNebulaBrightness;
  uniform float uSwirl;
  uniform float uIntroPhase;
  uniform float uIntroVis;
  uniform float uNebulaTreeGlow; // 1.0 in violet/rose stardust themes, 0.35 in classic emerald pine

  varying float vAlpha;
  varying float vKind;
  varying float vPhase;
  varying float vHeightRatio;
  varying float vColorSlot;
  varying float vScatterWeight;
  varying float vTwinkle;
  varying float vWingBlend;
  varying float vWingSide;
  varying float vNebulaGlow;

  vec3 rotateY(vec3 p, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  }

  void main() {
    float densityVis = smoothstep(uDensity + 0.04, uDensity - 0.04, aSeed) * uIntroVis;
    if (densityVis <= 0.001) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      return;
    }

    vec3 normalPos =
      aPosTree * uWeights.x +
      aPosScatter * uWeights.y +
      aPosSnow * uWeights.z +
      aPosHeart * uWeights.w;

    vec3 pos = normalPos;
    float wingBlend = 0.0;

    if (uIntroPhase < 1.999) {
      vec3 burstOrigin = vec3(0.0, 0.85, 0.0) + normalize(aPosWings + vec3(0.001)) * (0.25 + aSeed * 0.65);
      if (uIntroPhase <= 1.0) {
        float t1 = smoothstep(0.0, 1.0, uIntroPhase);
        pos = mix(burstOrigin, aPosWings, t1);
        pos.y += sin(t1 * 3.14159 + aPhase) * 0.45 * (1.0 - t1);
        wingBlend = smoothstep(0.15, 0.85, t1);
      } else {
        float t2 = smoothstep(0.0, 1.0, uIntroPhase - 1.0);
        pos = mix(aPosWings, normalPos, t2);
        float gatherSwirl = sin(t2 * 3.14159) * (1.1 + aSeed * 1.6);
        pos = rotateY(pos, gatherSwirl);
        wingBlend = 1.0 - smoothstep(0.08, 0.88, t2);
      }
    }

    vWingBlend = wingBlend;
    vWingSide = smoothstep(-2.4, 2.4, aPosWings.x);

    float swirlAngle = uSwirl * (0.8 + aSeed * 1.9) * (1.0 - aHeightRatio * 0.45);
    if (abs(swirlAngle) > 0.001) {
      pos = rotateY(pos, swirlAngle);
      pos.y += sin(uSwirl * 3.14159 + aPhase) * 0.35 * abs(uSwirl);
    }

    float t = uTime;
    vec3 treeDrift = vec3(
      sin(t * 0.9 + aPhase) * 0.032,
      cos(t * 0.72 + aPhase * 1.3) * 0.028,
      cos(t * 0.85 + aPhase * 0.7) * 0.032
    ) * (0.35 + (1.0 - aHeightRatio) * 0.85);

    vec3 scatterDrift = vec3(
      sin(t * 0.32 + aPhase) * 0.42,
      cos(t * 0.28 + aPhase * 1.1) * 0.38,
      sin(t * 0.25 + aPhase * 0.6) * 0.42
    );

    vec3 snowDrift = vec3(
      sin(t * 0.55 + aPhase) * 0.1,
      sin(t * 0.8 + aPhase * 1.4) * 0.13,
      cos(t * 0.55 + aPhase) * 0.1
    );

    float beat = 1.0 + 0.045 * pow(max(0.0, sin(t * 2.1)), 4.0);
    vec3 heartOffset = aPosHeart * (beat - 1.0);

    pos += treeDrift * uWeights.x
         + scatterDrift * uWeights.y
         + snowDrift * uWeights.z
         + heartOffset * uWeights.w;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkleFreq = (aKind > 0.5 && aKind < 2.5) ? 3.0 : 1.7;
    float twinkle = 0.56 + 0.44 * sin(t * twinkleFreq + aPhase * 6.2831);
    float burstTwinkle = pow(max(0.0, sin(t * 2.2 + aPhase * 11.3)), 6.0);

    float modeSizeBoost = 1.0 + uWeights.y * 0.28 + uWeights.z * 0.08 + uWeights.w * 0.1;
    float sparkleBoost = 1.0 + burstTwinkle * 0.62;
    // Kind 0: lush diamond-stardust pine mantle
    // Kind 1: sharp 4-point cross sparkle (✦)
    // Kind 2: glowing core & warm fairy bulb
    // Kind 3: outer dreamy bokeh & velvet nebula mist
    float kindSizeScale = aKind < 0.5 ? 0.88 : (aKind < 1.5 ? 1.32 : (aKind < 2.5 ? 0.96 : 1.22));

    float dist = max(2.2, -mvPosition.z);
    gl_PointSize = clamp(
      aSize * kindSizeScale * modeSizeBoost * sparkleBoost * uPixelRatio * (48.0 / dist),
      1.1,
      20.0
    );

    // Calibrated energy for 52,000 additive particles: vivid saturated lavender-magenta without clipping white!
    float apexAtten = mix(1.0, 1.0 - 0.5 * smoothstep(0.72, 1.0, aHeightRatio), uWeights.x);
    float skirtBoost = 1.0 + 0.14 * (1.0 - smoothstep(0.0, 0.25, aHeightRatio)) * uWeights.x;
    float modeEnergy = uWeights.x * (0.23 + 0.03 * uNebulaTreeGlow) + uWeights.y * 0.32 + uWeights.z * 0.22 + uWeights.w * 0.24;
    float kindEnergy = aKind < 0.5 ? 0.78 : (aKind < 1.5 ? 1.22 : (aKind < 2.5 ? 1.08 : 0.32));

    float brightness = mix(uTreeBrightness, uNebulaBrightness, uWeights.y);
    vAlpha = densityVis * apexAtten * skirtBoost * modeEnergy * kindEnergy * (0.52 + 0.48 * twinkle) * clamp(brightness, 0.3, 1.85);
    vKind = aKind;
    vPhase = aPhase;
    vHeightRatio = aHeightRatio;
    vColorSlot = aColorSlot;
    vScatterWeight = uWeights.y;
    vTwinkle = twinkle + burstTwinkle * 0.72;
    vNebulaGlow = uNebulaTreeGlow;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uTipColor;
  uniform vec3 uGarlandColor;
  uniform vec3 uWarmColor;
  uniform vec3 uCrimsonColor;

  varying float vAlpha;
  varying float vKind;
  varying float vPhase;
  varying float vHeightRatio;
  varying float vColorSlot;
  varying float vScatterWeight;
  varying float vTwinkle;
  varying float vWingBlend;
  varying float vWingSide;
  varying float vNebulaGlow;

  void main() {
    if (vAlpha <= 0.004) discard;

    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;

    float shape = 0.0;

    if (vKind < 0.5) {
      // Kind 0: Crisp sparkling stardust needle pinpoint (preserves rich violet-pink saturation!)
      float core = exp(-r * r * 52.0);
      float body = exp(-r * r * 18.0) * (0.16 + 0.06 * vNebulaGlow);
      shape = core + body;
    } else if (vKind < 1.5) {
      // Kind 1: Sharp glittering 4-point cross sparkle (✦)
      vec2 p = abs(uv);
      float hRay = exp(-p.y * 56.0) * exp(-p.x * 6.5);
      float vRay = exp(-p.x * 56.0) * exp(-p.y * 6.5);
      float diag = exp(-(p.x + p.y) * 26.0) * 0.22;
      float core = exp(-r * r * 52.0);
      shape = clamp(core + (hRay + vRay) * 0.82 + diag, 0.0, 1.15);
    } else if (vKind < 2.5) {
      // Kind 2: Radiant embedded fairy bulbs
      float core = exp(-r * r * 54.0) * 1.0;
      float glow = exp(-r * r * 14.0) * 0.24;
      shape = core + glow;
    } else {
      // Kind 3: Soft circular bokeh & dreamy velvet starlight mist
      float center = exp(-r * r * 16.0) * 0.34;
      float ring = exp(-pow((r - 0.32) * 13.0, 2.0)) * 0.14;
      shape = center + ring;
    }

    vec3 col;
    if (vKind > 1.5 && vKind < 2.5) {
      if (vColorSlot < 0.32) {
        col = uCrimsonColor;
      } else if (vColorSlot < 0.72) {
        col = uWarmColor;
      } else {
        col = uGarlandColor;
      }
    } else if (vKind < 0.5) {
      vec3 foliage = mix(uCoreColor, uMidColor, smoothstep(0.05, 0.76, vColorSlot));
      col = mix(foliage, uTipColor, smoothstep(0.7, 0.98, vColorSlot * 0.72 + vHeightRatio * 0.32));
    } else {
      vec3 baseMix = mix(uMidColor, uTipColor, smoothstep(0.12, 0.88, vColorSlot));
      col = mix(baseMix, uWarmColor, step(0.62, vColorSlot) * 0.72);
    }

    if (vScatterWeight > 0.01 && ((vKind > 0.5 && vKind < 1.5) || vKind > 2.5)) {
      vec3 cosmosTint = vColorSlot < 0.34
        ? vec3(1.0, 0.86, 0.48)
        : (vColorSlot < 0.67 ? vec3(0.98, 0.62, 0.82) : vec3(0.62, 0.86, 1.0));
      col = mix(col, cosmosTint, vScatterWeight * 0.72);
    }

    if (vWingBlend > 0.01) {
      vec3 leftWing = mix(vec3(0.72, 0.45, 1.0), vec3(0.98, 0.76, 1.0), vColorSlot);
      vec3 rightWing = mix(vec3(0.24, 0.9, 0.92), vec3(0.78, 0.99, 1.0), vColorSlot);
      vec3 auroraWingCol = mix(leftWing, rightWing, vWingSide);
      col = mix(col, auroraWingCol, vWingBlend * 0.94);
    }

    float hotMask = (vKind > 0.5 && vKind < 2.5) ? smoothstep(0.84, 1.16, shape) * 0.35 : 0.0;
    col = mix(col, vec3(1.0, 0.98, 0.96), hotMask);

    float finalAlpha = clamp(shape * vAlpha, 0.0, 0.82);
    gl_FragColor = vec4(col * (0.86 + 0.22 * vTwinkle), finalAlpha);
  }
`;

export class TreeParticles {
  constructor(count = 52000) {
    this.count = count;
    this.group = new THREE.Group();
    this._targetCoreOpacity = 0.28;
    this._targetNebulaGlow = 1.0;

    this._buildCoreSilhouette();
    this._buildGeometry();
    this._buildMaterial();
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.group.add(this.points);
  }

  _buildCoreSilhouette() {
    const coreGeo = new THREE.ConeGeometry(TREE_BASE_RADIUS * 0.68, TREE_HEIGHT * 0.9, 36, 18, true);
    coreGeo.translate(0, TREE_Y_MIN + 0.55 + TREE_HEIGHT * 0.45, 0);

    this.innerCoreUniforms = {
      uColor: { value: new THREE.Color('#180b2e') },
      uOpacity: { value: 0.28 },
    };

    this.innerCoreMat = new THREE.ShaderMaterial({
      uniforms: this.innerCoreUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float bottomFade = smoothstep(0.0, 0.26, vUv.y);
          float topFade = smoothstep(1.0, 0.86, vUv.y);
          float edgeSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.5);
          float alpha = bottomFade * topFade * edgeSoft * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    this.innerCoreMesh = new THREE.Mesh(coreGeo, this.innerCoreMat);
    this.innerCoreMesh.renderOrder = -1;
    this.group.add(this.innerCoreMesh);
  }

  _buildGeometry() {
    const rand = seededRand(20261225);
    const n = this.count;

    const posTree = new Float32Array(n * 3);
    const posScatter = new Float32Array(n * 3);
    const posSnow = new Float32Array(n * 3);
    const posHeart = new Float32Array(n * 3);
    const posWings = new Float32Array(n * 3);
    const sizes = new Float32Array(n);
    const phases = new Float32Array(n);
    const seeds = new Float32Array(n);
    const kinds = new Float32Array(n);
    const heightRatios = new Float32Array(n);
    const colorSlots = new Float32Array(n);

    const foliageCount = Math.floor(n * 0.66);
    const fairyCount = Math.floor(n * 0.2);

    for (let i = 0; i < n; i++) {
      const i3 = i * 3;
      seeds[i] = rand();
      phases[i] = rand() * Math.PI * 2;
      colorSlots[i] = rand();

      let tx = 0;
      let ty = 0;
      let tz = 0;
      let hRatio = 0;

      if (i < foliageCount) {
        // Lush spruce stardust canopy with thick glittering bottom skirt
        const u = rand();
        hRatio = 1.0 - Math.pow(u, 0.66);
        const yRaw = TREE_Y_MIN + hRatio * TREE_HEIGHT;

        const tiers = 10.0;
        const tierPhase = hRatio * tiers * Math.PI * 2.0;
        const tierFlare = 1.0 + 0.2 * Math.pow(0.5 + 0.5 * Math.sin(tierPhase - 0.5), 1.6);
        // Subtle elegant flare at the very bottom skirt so the tree melts into the glowing base sea
        const skirtFlare = 1.0 + 0.16 * Math.exp(-hRatio * 7.5);
        const coneProfile = Math.pow(1.0 - hRatio, 1.04) * TREE_BASE_RADIUS * tierFlare * skirtFlare;

        const shellBias = rand() < 0.7 ? 0.58 + 0.42 * Math.pow(rand(), 0.44) : 0.12 + 0.88 * rand();
        const radius = coneProfile * shellBias;

        const angle = rand() * Math.PI * 2;
        const lobe = 1.0 + 0.08 * Math.sin(angle * 7.0 + hRatio * 16.0);
        const finalR = radius * lobe;
        const droop = shellBias * shellBias * (1.0 - hRatio) * 0.36;

        tx = Math.cos(angle) * finalR;
        ty = Math.max(TREE_Y_MIN, yRaw - droop + (rand() - 0.5) * 0.18);
        tz = Math.sin(angle) * finalR;

        const isSparkle = rand() < 0.15;
        kinds[i] = isSparkle ? 1.0 : 0.0;
        sizes[i] = isSparkle
          ? 0.72 + rand() * 1.15
          : 0.45 + Math.pow(rand(), 1.35) * 0.95;
      } else if (i < foliageCount + fairyCount) {
        // Radiant core stardust heart + warm sparkling micro-fairy bulbs throughout the boughs
        hRatio = 1.0 - Math.pow(rand(), 0.7);
        const angle = rand() * Math.PI * 2;
        const tiers = 10.0;
        const tierFlare = 1.0 + 0.16 * Math.pow(0.5 + 0.5 * Math.sin(hRatio * tiers * Math.PI * 2 - 0.4), 1.5);
        const isInnerHeart = rand() < 0.36;
        const radialBand = isInnerHeart ? 0.15 + rand() * 0.52 : 0.82 + rand() * 0.22;
        const r = Math.pow(1.0 - hRatio, 1.04) * TREE_BASE_RADIUS * tierFlare * radialBand;

        tx = Math.cos(angle) * r;
        ty = TREE_Y_MIN + 0.06 + hRatio * (TREE_HEIGHT - 0.22) + (rand() - 0.5) * 0.18;
        tz = Math.sin(angle) * r;

        kinds[i] = rand() < 0.25 ? 1.0 : 2.0;
        sizes[i] = isInnerHeart ? 0.9 + rand() * 1.15 : 0.65 + rand() * 0.85;
      } else {
        // Dreamy outer velvet stardust mist & glittering bokeh halos hugging the silhouette
        hRatio = Math.pow(rand(), 1.32);
        const angle = rand() * Math.PI * 2;
        const baseCone = Math.pow(1.0 - hRatio, 1.02) * TREE_BASE_RADIUS;
        const r = baseCone * (0.9 + rand() * 0.48) + (1.0 - hRatio) * 0.55;

        tx = Math.cos(angle) * r;
        ty = TREE_Y_MIN + hRatio * (TREE_HEIGHT * 0.97) + (rand() - 0.5) * 0.42;
        tz = Math.sin(angle) * r;

        kinds[i] = rand() < 0.45 ? 1.0 : 3.0;
        sizes[i] = 0.82 + rand() * 1.45;
      }

      posTree[i3] = tx;
      posTree[i3 + 1] = ty;
      posTree[i3 + 2] = tz;
      heightRatios[i] = THREE.MathUtils.clamp(hRatio, 0, 1);

      // 2) DISPERSED SKY FULL OF MEMORIES TARGET
      const theta = rand() * Math.PI * 2;
      const cosPhi = 2.0 * rand() - 1.0;
      const sinPhi = Math.sqrt(Math.max(0, 1.0 - cosPhi * cosPhi));
      const rad = 5.2 + Math.pow(rand(), 0.62) * 15.5;
      posScatter[i3] = Math.cos(theta) * sinPhi * rad * 1.3;
      posScatter[i3 + 1] = cosPhi * rad * 0.8 + 0.35;
      posScatter[i3 + 2] = Math.sin(theta) * sinPhi * rad * 1.08;

      // 3) 3D CRYSTAL SNOWFLAKE + ORBIT RING TARGET (星雪)
      if (rand() < 0.62) {
        const arm = Math.floor(rand() * 6);
        const armAngle = (arm * Math.PI) / 3;
        const distAlong = 0.3 + Math.pow(rand(), 0.78) * 5.4;
        let sx = Math.cos(armAngle) * distAlong;
        let sy = Math.sin(armAngle) * distAlong;

        if (rand() < 0.45 && distAlong > 1.2) {
          const barbSide = rand() < 0.5 ? 1 : -1;
          const barbAngle = armAngle + (barbSide * Math.PI) / 3;
          const barbLen = rand() * Math.min(1.75, distAlong * 0.44);
          sx += Math.cos(barbAngle) * barbLen;
          sy += Math.sin(barbAngle) * barbLen;
        }
        const thickness = (rand() - 0.5) * (0.45 + (1.0 - distAlong / 5.8) * 0.4);
        posSnow[i3] = sx + (rand() - 0.5) * 0.16;
        posSnow[i3 + 1] = sy * 0.92 + 0.2 + (rand() - 0.5) * 0.16;
        posSnow[i3 + 2] = thickness + sy * 0.25;
      } else {
        const a = rand() * Math.PI * 2;
        const ringR = 5.5 + (rand() - 0.5) * 2.3;
        posSnow[i3] = Math.cos(a) * ringR;
        posSnow[i3 + 1] = (rand() - 0.5) * 1.2 + Math.sin(a * 2.0) * 0.45;
        posSnow[i3 + 2] = Math.sin(a) * ringR;
      }

      // 4) 3D VOLUMETRIC SPARKLING HEART TARGET (心愿)
      const ht = rand() * Math.PI * 2;
      const hx = 16.0 * Math.pow(Math.sin(ht), 3);
      const hy =
        13.0 * Math.cos(ht) -
        5.0 * Math.cos(2.0 * ht) -
        2.0 * Math.cos(3.0 * ht) -
        Math.cos(4.0 * ht);
      const fill = Math.pow(rand(), 0.48);
      const scaleH = 0.3 * (0.35 + 0.65 * fill);
      const depthH = (rand() - 0.5) * 2.5 * Math.sqrt(Math.max(0.05, 1.0 - fill * 0.55));
      posHeart[i3] = hx * scaleH + (rand() - 0.5) * 0.16;
      posHeart[i3 + 1] = hy * scaleH + 0.65 + (rand() - 0.5) * 0.16;
      posHeart[i3 + 2] = depthH;

      // 5) DUAL SYMMETRICAL AURORA WINGS TARGET
      const side = i % 2 === 0 ? -1 : 1;
      const uWing = Math.pow(rand(), 0.72);
      const spreadX = side * (0.45 + uWing * 8.8);
      const curveY = -1.65 + Math.pow(uWing, 1.65) * 5.8 + Math.sin(uWing * Math.PI * 1.4) * 0.65;
      const featherBand = (rand() - 0.5) * (1.3 + uWing * 1.85);
      const featherZ = (rand() - 0.5) * 2.2 - Math.pow(uWing, 1.3) * 1.6;
      posWings[i3] = spreadX + (rand() - 0.5) * 0.45;
      posWings[i3 + 1] = curveY + featherBand;
      posWings[i3 + 2] = featherZ;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(posTree, 3));
    geom.setAttribute('aPosTree', new THREE.BufferAttribute(posTree, 3));
    geom.setAttribute('aPosScatter', new THREE.BufferAttribute(posScatter, 3));
    geom.setAttribute('aPosSnow', new THREE.BufferAttribute(posSnow, 3));
    geom.setAttribute('aPosHeart', new THREE.BufferAttribute(posHeart, 3));
    geom.setAttribute('aPosWings', new THREE.BufferAttribute(posWings, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geom.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
    geom.setAttribute('aHeightRatio', new THREE.BufferAttribute(heightRatios, 1));
    geom.setAttribute('aColorSlot', new THREE.BufferAttribute(colorSlots, 1));
    this.geometry = geom;
  }

  _buildMaterial() {
    this.uniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uWeights: { value: new THREE.Vector4(1, 0, 0, 0) },
      uDensity: { value: 1.0 },
      uTreeBrightness: { value: 1.12 },
      uNebulaBrightness: { value: 1.12 },
      uSwirl: { value: 0 },
      uIntroPhase: { value: 2.0 },
      uIntroVis: { value: 1.0 },
      uNebulaTreeGlow: { value: 1.0 },
      uCoreColor: { value: new THREE.Color('#9c72e4') },
      uMidColor: { value: new THREE.Color('#f0c4f8') },
      uTipColor: { value: new THREE.Color('#fff9fd') },
      uGarlandColor: { value: new THREE.Color('#fff8ec') },
      uWarmColor: { value: new THREE.Color('#ffe2a8') },
      uCrimsonColor: { value: new THREE.Color('#ff7ec0') },
    };

    this.targetColors = {
      core: new THREE.Color('#9c72e4'),
      mid: new THREE.Color('#f0c4f8'),
      tip: new THREE.Color('#fff9fd'),
      garland: new THREE.Color('#fff8ec'),
      warm: new THREE.Color('#ffe2a8'),
      crimson: new THREE.Color('#ff7ec0'),
      innerShade: new THREE.Color('#180b2e'),
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  setTheme(theme) {
    this.targetColors.core.set(theme.foliageCore);
    this.targetColors.mid.set(theme.foliageMid);
    this.targetColors.tip.set(theme.foliageTip);
    this.targetColors.garland.set(theme.garlandPrimary);
    this.targetColors.warm.set(theme.accentWarm);
    this.targetColors.crimson.set(theme.accentCrimson);
    this.targetColors.innerShade.set(theme.innerCoreColor || '#180b2e');

    const isStardust = theme.style === 'stardust';
    this._targetCoreOpacity = isStardust ? 0.72 : 0.84;
    this._targetNebulaGlow = isStardust ? 1.0 : 0.35;
  }

  setPixelRatio(pr) {
    this.uniforms.uPixelRatio.value = pr;
  }

  update(time, dt, weights, swirlAmount, settings, introPhase = 2.0, introVis = 1.0) {
    this.uniforms.uTime.value = time;
    this.uniforms.uWeights.value.copy(weights);
    this.uniforms.uSwirl.value = swirlAmount;
    this.uniforms.uDensity.value = settings.particleDensity;
    this.uniforms.uTreeBrightness.value = settings.treeBrightness;
    this.uniforms.uNebulaBrightness.value = settings.nebulaBrightness;
    this.uniforms.uIntroPhase.value = introPhase;
    this.uniforms.uIntroVis.value = introVis;

    const lerpRate = Math.min(1, dt * 4.5);
    this.uniforms.uCoreColor.value.lerp(this.targetColors.core, lerpRate);
    this.uniforms.uMidColor.value.lerp(this.targetColors.mid, lerpRate);
    this.uniforms.uTipColor.value.lerp(this.targetColors.tip, lerpRate);
    this.uniforms.uGarlandColor.value.lerp(this.targetColors.garland, lerpRate);
    this.uniforms.uWarmColor.value.lerp(this.targetColors.warm, lerpRate);
    this.uniforms.uCrimsonColor.value.lerp(this.targetColors.crimson, lerpRate);
    this.uniforms.uNebulaTreeGlow.value = THREE.MathUtils.lerp(
      this.uniforms.uNebulaTreeGlow.value,
      this._targetNebulaGlow,
      lerpRate
    );

    const introCoreGate = THREE.MathUtils.smoothstep(introPhase, 1.48, 1.96);
    const coreVis = THREE.MathUtils.smoothstep(weights.x, 0.45, 0.96) * introCoreGate;
    this.innerCoreMesh.visible = coreVis > 0.01;
    this.innerCoreUniforms.uOpacity.value = THREE.MathUtils.lerp(
      this.innerCoreUniforms.uOpacity.value,
      this._targetCoreOpacity * coreVis,
      lerpRate
    );
    this.innerCoreUniforms.uColor.value.lerp(this.targetColors.innerShade, lerpRate);
  }
}
