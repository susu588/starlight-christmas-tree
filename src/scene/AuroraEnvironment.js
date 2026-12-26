import * as THREE from 'three';

function seededRand(seed = 12262026) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createPineHorizonTexture() {
  const w = 2048;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const rand = seededRand(881225);

  ctx.clearRect(0, 0, w, h);

  const mist = ctx.createLinearGradient(0, h * 0.35, 0, h);
  mist.addColorStop(0, 'rgba(24, 18, 56, 0)');
  mist.addColorStop(0.65, 'rgba(18, 12, 42, 0.16)');
  mist.addColorStop(1, 'rgba(4, 3, 12, 0.78)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, w, h);

  const drawSpruce = (x, baseY, treeH, treeW, color) => {
    ctx.fillStyle = color;
    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers;
      const topY = baseY - treeH * (1 - f * 0.68);
      const botY = baseY - treeH * (0.58 - f * 0.58);
      const hw = treeW * (0.22 + f * 0.36);
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x - hw, botY);
      ctx.lineTo(x + hw, botY);
      ctx.closePath();
      ctx.fill();
    }
  };

  for (let i = 0; i < 120; i++) {
    drawSpruce(rand() * w, h, 38 + rand() * 64, 22 + rand() * 30, 'rgba(6, 7, 18, 0.5)');
  }
  for (let i = 0; i < 150; i++) {
    const x = (i / 150) * w + (rand() - 0.5) * 14;
    drawSpruce(x, h, 34 + rand() * 78, 20 + rand() * 32, 'rgba(3, 4, 12, 0.85)');
  }
  ctx.fillStyle = 'rgba(3, 3, 10, 0.92)';
  ctx.fillRect(0, h - 16, w, 16);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class AuroraEnvironment {
  constructor(tier = 'desktop') {
    this.tier = tier;
    this.group = new THREE.Group();
    this.auroraGroup = new THREE.Group();
    this.landscapeGroup = new THREE.Group();
    this.skyGroup = new THREE.Group();
    this.group.add(this.skyGroup, this.auroraGroup, this.landscapeGroup);

    this.rand = seededRand(202612259);
    this._targetAuroraOpacity = 0.16;

    this._buildDeepSkyStars(tier === 'mobile' ? 1300 : tier === 'tablet' ? 2000 : 2800);
    this._buildAuroraCurtains();
    this._buildPineHorizon();
    this._buildGalaxyStardustFloor(tier === 'mobile' ? 10500 : tier === 'tablet' ? 17500 : 28500);
  }

  _buildDeepSkyStars(count) {
    // Crisp deep-space starfield dome framing the giant fireworks and dark cosmos
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const tints = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const theta = this.rand() * Math.PI * 2;
      const phi = Math.acos(0.08 + this.rand() * 0.92); // upper hemisphere
      const r = 46 + this.rand() * 20;
      positions[i3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i3 + 1] = Math.cos(phi) * r - 4.0;
      positions[i3 + 2] = Math.sin(phi) * Math.sin(theta) * r;

      const bright = this.rand() < 0.12;
      sizes[i] = bright ? 1.15 + this.rand() * 1.1 : 0.35 + Math.pow(this.rand(), 1.6) * 0.72;
      phases[i] = this.rand() * Math.PI * 2;
      tints[i] = this.rand();
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aTint', new THREE.BufferAttribute(tints, 1));

    this.skyUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute float aTint;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vTint;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.42 + 0.58 * sin(uTime * 1.8 + aPhase * 7.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (130.0 / max(12.0, -mv.z)), 1.0, 9.0);
          vAlpha = tw * 0.78;
          vTint = aTint;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vTint;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;
          float s = exp(-r * r * 32.0);
          vec3 col = vTint < 0.35 ? vec3(0.84, 0.88, 1.0) : (vTint < 0.7 ? vec3(1.0, 0.96, 0.9) : vec3(0.95, 0.82, 1.0));
          gl_FragColor = vec4(col, s * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.skyStars = new THREE.Points(geom, mat);
    this.skyStars.frustumCulled = false;
    this.skyGroup.add(this.skyStars);
  }

  _buildAuroraCurtains() {
    this.auroraUniforms = {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#6a44e8') },
      uColorB: { value: new THREE.Color('#c86ce0') },
      uColorC: { value: new THREE.Color('#4298f5') },
      uOpacity: { value: 0.16 },
    };

    this.targetAurora = {
      a: new THREE.Color('#6a44e8'),
      b: new THREE.Color('#c86ce0'),
      c: new THREE.Color('#4298f5'),
    };

    const auroraMat = new THREE.ShaderMaterial({
      uniforms: this.auroraUniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(uv.x * 12.566 + uTime * 0.32) * 2.2
                     + cos(uv.x * 25.132 - uTime * 0.2) * 1.1;
          p.z += wave;
          p.y += sin(uv.x * 18.84 + uTime * 0.25) * 0.85;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;
        uniform float uOpacity;
        varying vec2 vUv;

        float hash(float n) { return fract(sin(n) * 43758.5453); }
        float noise1D(float x) {
          float i = floor(x);
          float f = fract(x);
          float u = f * f * (3.0 - 2.0 * f);
          return mix(hash(i), hash(i + 1.0), u);
        }

        void main() {
          float x = vUv.x * 10.0;
          float n1 = noise1D(x + uTime * 0.14);
          float n2 = noise1D(x * 2.2 - uTime * 0.2);
          float curtain = smoothstep(0.24, 0.95, n1 * 0.62 + n2 * 0.38);

          float y = vUv.y;
          float vProfile = smoothstep(0.0, 0.28, y) * pow(1.0 - smoothstep(0.22, 1.0, y), 1.8);
          float hProfile = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          float softRays = 0.85 + 0.15 * sin(vUv.x * 54.0 + uTime * 0.6 + n2 * 4.0);

          vec3 col = mix(uColorA, uColorB, smoothstep(0.12, 0.55, y + n2 * 0.18));
          col = mix(col, uColorC, smoothstep(0.48, 0.9, y + n1 * 0.2));

          float alpha = curtain * vProfile * hProfile * softRays * uOpacity * 0.42;
          if (alpha <= 0.003) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const band1Geo = new THREE.CylinderGeometry(38, 42, 17, 64, 10, true, Math.PI * 0.6, Math.PI * 0.8);
    const band1 = new THREE.Mesh(band1Geo, auroraMat);
    band1.position.set(0, 9.6, -5);
    band1.rotation.x = 0.1;

    const band2Geo = new THREE.CylinderGeometry(48, 52, 19, 56, 8, true, Math.PI * 0.54, Math.PI * 0.92);
    const band2 = new THREE.Mesh(band2Geo, auroraMat);
    band2.position.set(0, 11.8, -9);
    band2.rotation.y = 0.2;

    this.auroraGroup.add(band1, band2);
  }

  _buildPineHorizon() {
    const tex = createPineHorizonTexture();
    const cylGeo = new THREE.CylinderGeometry(40, 40, 5.4, 64, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.72,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.horizonMesh = new THREE.Mesh(cylGeo, mat);
    this.horizonMesh.position.y = -2.35;
    this.landscapeGroup.add(this.horizonMesh);
  }

  _buildGalaxyStardustFloor(count) {
    // Expansive, ultra-dense 3D glittering stardust ocean with dramatic near-camera bokeh gems
    // carpeting the entire foreground and radiating in glowing galactic spiral waves!
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const distNorm = new Float32Array(count);
    const colorSlots = new Float32Array(count);
    const kinds = new Float32Array(count); // 0 = diamond dust, 1 = prominent foreground bokeh gem, 2 = sharp glint

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const roll = i / count;
      let rNorm;
      let a;
      let r;

      if (roll < 0.42) {
        // 6 sweeping galactic spiral wave arms starting outside the base gift ring (r >= 4.2)
        const arm = i % 6;
        rNorm = Math.pow(this.rand(), 0.72);
        r = 4.2 + rNorm * 27.0;
        const armBase = (arm / 6) * Math.PI * 2 + r * 0.21;
        const spread = (this.rand() - 0.5) * (0.55 + rNorm * 1.45);
        a = armBase + spread;
      } else if (roll < 0.76) {
        // Broad sparkling stardust carpet across the entire floor with clean velvet black gaps!
        rNorm = Math.pow(this.rand(), 0.58);
        r = 4.6 + rNorm * 28.5;
        a = this.rand() * Math.PI * 2;
      } else {
        // Dedicated foreground camera-facing bokeh gems
        rNorm = Math.pow(this.rand(), 0.65);
        r = 5.6 + rNorm * 22.0;
        a = this.rand() * Math.PI * 2;
      }

      const rippleY = Math.sin(r * 0.75 + a * 2.0) * 0.14 + Math.cos(r * 0.4) * 0.07;
      positions[i3] = Math.cos(a) * r;
      positions[i3 + 1] = -4.34 + rippleY + (this.rand() - 0.5) * 0.2;
      positions[i3 + 2] = Math.sin(a) * r;

      const kRoll = this.rand();
      if (kRoll < 0.14) {
        kinds[i] = 1.0; // Crisp optical Bokeh gem (distinct individual orb, never foggy!)
        sizes[i] = 0.85 + Math.pow(this.rand(), 1.35) * 1.15;
      } else if (kRoll < 0.32) {
        kinds[i] = 2.0; // Sharp 4-point diamond floor glint
        sizes[i] = 0.52 + this.rand() * 0.75;
      } else {
        kinds[i] = 0.0; // Fine glittering diamond sand
        sizes[i] = 0.22 + Math.pow(this.rand(), 1.45) * 0.52;
      }

      phases[i] = this.rand() * Math.PI * 2;
      distNorm[i] = THREE.MathUtils.clamp((r - 4.2) / 28.0, 0, 1);
      colorSlots[i] = this.rand();
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aDist', new THREE.BufferAttribute(distNorm, 1));
    geom.setAttribute('aSlot', new THREE.BufferAttribute(colorSlots, 1));
    geom.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

    this.iceUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uColorNear: { value: new THREE.Color('#ffe8f8') },
      uColorMid: { value: new THREE.Color('#cca8ff') },
      uColorFar: { value: new THREE.Color('#6654a8') },
      uBrightness: { value: 1.15 },
    };

    this.targetFloor = {
      near: new THREE.Color('#ffe8f8'),
      mid: new THREE.Color('#cca8ff'),
      far: new THREE.Color('#6654a8'),
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.iceUniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute float aDist;
        attribute float aSlot;
        attribute float aKind;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uBrightness;
        varying float vAlpha;
        varying float vDist;
        varying float vSlot;
        varying float vKind;

        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;

          float depth = max(1.8, -mv.z);
          float tw = 0.44 + 0.56 * sin(uTime * 2.1 + aPhase * 6.2831);
          float sparkle = pow(max(0.0, sin(uTime * 2.7 + aPhase * 12.1)), 5.0);

          // Crisp shallow-DOF size boost for foreground gems while preserving 65%+ dark velvet space!
          float nearCamBoost = 1.0 + smoothstep(18.0, 6.0, depth) * (aKind > 0.5 && aKind < 1.5 ? 0.75 : 0.25);
          float maxPx = (aKind > 0.5 && aKind < 1.5) ? 18.0 : 10.0;
          gl_PointSize = clamp(
            aSize * nearCamBoost * (1.0 + sparkle * 0.45) * uPixelRatio * (56.0 / depth),
            1.0,
            maxPx
          );

          float nearTreeBoost = 1.0 - smoothstep(0.0, 0.48, aDist);
          float fadeOut = 1.0 - smoothstep(0.72, 1.0, aDist);
          float kindAlpha = (aKind > 0.5 && aKind < 1.5) ? 0.42 : (aKind > 1.5 ? 0.65 : 0.46);
          vAlpha = (0.34 + 0.28 * nearTreeBoost) * kindAlpha * (tw + sparkle * 0.65) * fadeOut * min(1.4, uBrightness);
          vDist = aDist;
          vSlot = aSlot;
          vKind = aKind;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorNear;
        uniform vec3 uColorMid;
        uniform vec3 uColorFar;
        varying float vAlpha;
        varying float vDist;
        varying float vSlot;
        varying float vKind;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;

          float shape;
          if (vKind > 0.5 && vKind < 1.5) {
            // Crisp jewel-like optical Bokeh disc with dark-space separation
            float disc = smoothstep(0.46, 0.2, r) * 0.52;
            float center = exp(-r * r * 24.0) * 0.48;
            float rim = exp(-pow((r - 0.34) * 16.0, 2.0)) * 0.2;
            shape = disc + center + rim;
          } else if (vKind > 1.5) {
            vec2 p = abs(uv);
            float cross = (exp(-p.y * 46.0) * exp(-p.x * 6.8) + exp(-p.x * 46.0) * exp(-p.y * 6.8)) * 0.6;
            float core = exp(-r * r * 46.0);
            shape = clamp(core + cross, 0.0, 1.1);
          } else {
            float core = exp(-r * r * 46.0);
            float glow = exp(-r * r * 14.0) * 0.22;
            shape = core + glow;
          }

          vec3 col = mix(uColorNear, uColorMid, smoothstep(0.12, 0.82, vSlot));
          col = mix(col, uColorFar, smoothstep(0.42, 1.0, vDist) * 0.52);
          col = mix(col, vec3(1.0, 0.98, 0.97), smoothstep(0.72, 1.1, shape) * 0.42);
          gl_FragColor = vec4(col, clamp(shape * vAlpha * 0.72, 0.0, 0.88));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.icePoints = new THREE.Points(geom, mat);
    this.icePoints.frustumCulled = false;
    this.landscapeGroup.add(this.icePoints);
  }

  setTheme(theme) {
    if (theme.id === 'nebulaViolet') {
      this.targetAurora.a.set('#6a44e8');
      this.targetAurora.b.set('#c86ce0');
      this.targetAurora.c.set('#4298f5');
      this._targetAuroraOpacity = 0.15;
    } else if (theme.id === 'auroraRose') {
      this.targetAurora.a.set('#d45cb8');
      this.targetAurora.b.set('#58c6f5');
      this.targetAurora.c.set('#f5a87a');
      this._targetAuroraOpacity = 0.2;
    } else if (theme.id === 'silverFrost') {
      this.targetAurora.a.set('#30e0c4');
      this.targetAurora.b.set('#54b4ff');
      this.targetAurora.c.set('#9e74f5');
      this._targetAuroraOpacity = 0.42;
    } else {
      this.targetAurora.a.set('#26e69a');
      this.targetAurora.b.set('#38c4ee');
      this.targetAurora.c.set('#9060f0');
      this._targetAuroraOpacity = 0.44;
    }

    this.targetFloor.near.set(theme.floorNear || '#ffe8f8');
    this.targetFloor.mid.set(theme.floorMid || '#cca8ff');
    this.targetFloor.far.set(theme.floorFar || '#6654a8');
  }

  setPixelRatio(pr) {
    this.skyUniforms.uPixelRatio.value = pr;
    this.iceUniforms.uPixelRatio.value = pr;
  }

  update(time, dt, settings) {
    this.auroraGroup.visible = settings.showAurora;
    this.landscapeGroup.visible = settings.showLandscape;

    const lerpRate = Math.min(1, dt * 2.5);
    this.skyUniforms.uTime.value = time;
    this.skyStars.rotation.y = time * 0.006;

    this.auroraUniforms.uTime.value = time;
    const vistaBoost = settings.cameraPreset === 'panorama' ? 1.85 : 1.0;
    this.auroraUniforms.uOpacity.value = THREE.MathUtils.lerp(
      this.auroraUniforms.uOpacity.value,
      Math.min(0.62, this._targetAuroraOpacity * vistaBoost),
      lerpRate
    );
    this.auroraUniforms.uColorA.value.lerp(this.targetAurora.a, lerpRate);
    this.auroraUniforms.uColorB.value.lerp(this.targetAurora.b, lerpRate);
    this.auroraUniforms.uColorC.value.lerp(this.targetAurora.c, lerpRate);

    this.iceUniforms.uTime.value = time;
    this.iceUniforms.uBrightness.value = settings.nebulaBrightness || 1.1;
    this.iceUniforms.uColorNear.value.lerp(this.targetFloor.near, lerpRate);
    this.iceUniforms.uColorMid.value.lerp(this.targetFloor.mid, lerpRate);
    this.iceUniforms.uColorFar.value.lerp(this.targetFloor.far, lerpRate);

    this.icePoints.rotation.y = time * 0.016 * (settings.rotationSpeed ?? 1.0);
  }
}
