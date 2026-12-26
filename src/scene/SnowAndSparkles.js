import * as THREE from 'three';

function seededRand(seed = 512026) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class SnowAndSparkles {
  constructor(tier = 'desktop') {
    this.group = new THREE.Group();
    this.rand = seededRand(20261226);

    const snowCount = tier === 'mobile' ? 1400 : tier === 'tablet' ? 2100 : 2800;
    const starCount = tier === 'mobile' ? 750 : tier === 'tablet' ? 1150 : 1550;
    const fireflyCount = tier === 'mobile' ? 460 : tier === 'tablet' ? 750 : 1050;
    const bokehCount = tier === 'mobile' ? 75 : tier === 'tablet' ? 125 : 185;
    const meteorCount = tier === 'mobile' ? 3 : 5;

    this._buildSnow(snowCount);
    this._buildCrossSparkles(starCount);
    this._buildRisingMagicSparks(fireflyCount);
    this._buildForegroundBokeh(bokehCount);
    this._buildShootingStars(meteorCount);
  }

  _buildSnow(count) {
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);
    const isCrystal = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = (this.rand() - 0.5) * 36;
      positions[i3 + 1] = (this.rand() - 0.5) * 24;
      positions[i3 + 2] = (this.rand() - 0.5) * 28;
      const crystal = this.rand() < 0.24;
      isCrystal[i] = crystal ? 1.0 : 0.0;
      sizes[i] = crystal ? 1.35 + this.rand() * 1.05 : 0.3 + Math.pow(this.rand(), 1.45) * 0.92;
      speeds[i] = crystal ? 0.26 + this.rand() * 0.42 : 0.35 + this.rand() * 0.85;
      phases[i] = this.rand() * Math.PI * 2;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aCrystal', new THREE.BufferAttribute(isCrystal, 1));

    this.snowUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uDensity: { value: 0.95 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.snowUniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aSpeed;
        attribute float aPhase;
        attribute float aCrystal;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDensity;
        varying float vAlpha;
        varying float vCrystal;
        varying float vRot;

        void main() {
          float gate = step(fract(aPhase * 3.17), uDensity);
          if (gate < 0.5) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vAlpha = 0.0;
            return;
          }

          vec3 p = position;
          float fall = mod(p.y - uTime * aSpeed + 12.0, 24.0) - 12.0;
          p.y = fall;
          p.x += sin(uTime * 0.52 + aPhase) * 0.65;
          p.z += cos(uTime * 0.42 + aPhase * 1.3) * 0.5;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float szScale = aCrystal > 0.5 ? 102.0 : 62.0;
          gl_PointSize = clamp(aSize * uPixelRatio * (szScale / max(2.5, -mv.z)), 1.2, 28.0);

          float edgeFade = smoothstep(-12.0, -8.0, p.y) * smoothstep(12.0, 8.0, p.y);
          vAlpha = edgeFade * (0.48 + 0.38 * sin(uTime * 1.7 + aPhase));
          vCrystal = aCrystal;
          vRot = uTime * 0.55 + aPhase;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vCrystal;
        varying float vRot;

        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;

          float shape;
          if (vCrystal > 0.5) {
            float c = cos(vRot);
            float s = sin(vRot);
            vec2 p = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);
            float a = atan(p.y, p.x);
            float six = abs(cos(a * 3.0));
            float spokes = pow(six, 10.0) * smoothstep(0.49, 0.05, r);
            float ring = exp(-pow((r - 0.22) * 19.0, 2.0)) * pow(six, 3.0) * 0.72;
            float core = exp(-r * r * 50.0);
            shape = clamp(core + spokes * 0.96 + ring, 0.0, 1.05);
          } else {
            shape = exp(-r * r * 22.0) * 0.78;
          }

          gl_FragColor = vec4(0.96, 0.97, 1.0, shape * vAlpha * 0.76);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.snowPoints = new THREE.Points(geom, mat);
    this.snowPoints.frustumCulled = false;
    this.group.add(this.snowPoints);
  }

  _buildCrossSparkles(count) {
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#ffd87a'),
      new THREE.Color('#f8a2cc'),
      new THREE.Color('#9ce0ff'),
      new THREE.Color('#e2c4ff'),
      new THREE.Color('#ffffff'),
    ];

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const theta = this.rand() * Math.PI * 2;
      const rad = 5.0 + this.rand() * 22.0;
      positions[i3] = Math.cos(theta) * rad;
      positions[i3 + 1] = (this.rand() - 0.46) * 20;
      positions[i3 + 2] = Math.sin(theta) * rad - 2.5;

      sizes[i] = 0.8 + this.rand() * 1.65;
      phases[i] = this.rand() * Math.PI * 2;

      const col = palette[i % palette.length];
      colors[i3] = col.r;
      colors[i3 + 1] = col.g;
      colors[i3 + 2] = col.b;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    this.starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uBoost: { value: 1.0 },
      uDensity: { value: 0.95 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.starUniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 aColor;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uBoost;
        uniform float uDensity;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float gate = step(fract(aPhase * 5.71), uDensity);
          if (gate < 0.5) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vAlpha = 0.0;
            return;
          }
          vec3 p = position;
          p.y += sin(uTime * 0.35 + aPhase) * 0.35;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;

          float tw = 0.28 + 0.72 * pow(0.5 + 0.5 * sin(uTime * 2.5 + aPhase * 5.0), 2.5);
          gl_PointSize = clamp(aSize * (0.85 + tw * 0.5) * uPixelRatio * (84.0 / max(3.0, -mv.z)), 1.6, 26.0);
          vColor = aColor;
          vAlpha = tw * uBoost * 0.68;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 uv = abs(gl_PointCoord - 0.5);
          float r = length(uv);
          if (r > 0.5) discard;
          float h = exp(-uv.y * 44.0) * exp(-uv.x * 5.8);
          float v = exp(-uv.x * 44.0) * exp(-uv.y * 5.8);
          float core = exp(-r * r * 42.0);
          float s = clamp(core + (h + v) * 0.88, 0.0, 1.1);
          gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.55), s * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.starPoints = new THREE.Points(geom, mat);
    this.starPoints.frustumCulled = false;
    this.group.add(this.starPoints);
  }

  _buildRisingMagicSparks(count) {
    // Enchanted firefly stardust spiraling gracefully upward around the tree from the base sea!
    const seeds = new Float32Array(count * 3); // x: baseAngle, y: radius, z: speed
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const slots = new Float32Array(count);
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const a = this.rand() * Math.PI * 2;
      const r = 1.6 + Math.pow(this.rand(), 0.72) * 8.6;
      const spd = 0.42 + this.rand() * 0.88;
      seeds[i3] = a;
      seeds[i3 + 1] = r;
      seeds[i3 + 2] = spd;
      positions[i3] = Math.cos(a) * r;
      positions[i3 + 1] = -4.5 + this.rand() * 14.0;
      positions[i3 + 2] = Math.sin(a) * r;

      sizes[i] = 0.65 + Math.pow(this.rand(), 1.3) * 1.35;
      phases[i] = this.rand() * Math.PI * 2;
      slots[i] = this.rand();
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aOrbit', new THREE.BufferAttribute(seeds, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aSlot', new THREE.BufferAttribute(slots, 1));

    this.fireflyUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uDensity: { value: 0.95 },
      uColorA: { value: new THREE.Color('#ffe6a8') },
      uColorB: { value: new THREE.Color('#f4a6f8') },
      uColorC: { value: new THREE.Color('#9ce8ff') },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.fireflyUniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aOrbit;
        attribute float aSize;
        attribute float aPhase;
        attribute float aSlot;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDensity;
        varying float vAlpha;
        varying float vSlot;

        void main() {
          float gate = step(fract(aPhase * 7.31), uDensity);
          if (gate < 0.5) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vAlpha = 0.0;
            return;
          }

          float hSpan = 14.5;
          float hProg = fract((position.y + 4.5 + uTime * aOrbit.z) / hSpan);
          float y = -4.4 + hProg * hSpan;
          float swirlA = aOrbit.x + uTime * (0.22 + 0.16 * (1.0 - hProg)) + hProg * 2.4;
          float r = aOrbit.y * (1.0 - hProg * 0.25) + sin(uTime * 0.9 + aPhase) * 0.45;

          vec3 p = vec3(cos(swirlA) * r, y, sin(swirlA) * r);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;

          float pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 3.8 + aPhase * 8.0), 2.0);
          float env = smoothstep(0.0, 0.14, hProg) * smoothstep(1.0, 0.72, hProg);
          gl_PointSize = clamp(aSize * (0.85 + pulse * 0.45) * uPixelRatio * (82.0 / max(2.4, -mv.z)), 1.4, 22.0);
          vAlpha = env * pulse * 0.85;
          vSlot = aSlot;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;
        varying float vAlpha;
        varying float vSlot;

        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;
          float core = exp(-r * r * 36.0);
          float glow = exp(-r * r * 9.5) * 0.52;
          vec3 col = vSlot < 0.42 ? uColorA : (vSlot < 0.76 ? uColorB : uColorC);
          col = mix(col, vec3(1.0, 0.99, 0.96), core * 0.65);
          gl_FragColor = vec4(col, clamp((core + glow) * vAlpha, 0.0, 0.96));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.fireflyPoints = new THREE.Points(geom, mat);
    this.fireflyPoints.frustumCulled = false;
    this.group.add(this.fireflyPoints);
  }

  _buildForegroundBokeh(count) {
    // Whisper-soft out-of-focus foreground bokeh dust floating gently near the camera lens!
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const slots = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = (this.rand() - 0.5) * 24;
      positions[i3 + 1] = (this.rand() - 0.5) * 14;
      positions[i3 + 2] = 6.5 + this.rand() * 11.5; // Between tree and camera!
      sizes[i] = 1.4 + this.rand() * 2.6;
      phases[i] = this.rand() * Math.PI * 2;
      slots[i] = this.rand();
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aSlot', new THREE.BufferAttribute(slots, 1));

    this.bokehUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uDensity: { value: 0.95 },
      uColorA: { value: new THREE.Color('#ffdff4') },
      uColorB: { value: new THREE.Color('#c8a8ff') },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.bokehUniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute float aSlot;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDensity;
        varying float vAlpha;
        varying float vSlot;

        void main() {
          float gate = step(fract(aPhase * 4.91), uDensity);
          if (gate < 0.5) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vAlpha = 0.0;
            return;
          }
          vec3 p = position;
          p.x += sin(uTime * 0.25 + aPhase) * 0.9;
          p.y += cos(uTime * 0.2 + aPhase * 1.4) * 0.65;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float depth = max(2.6, -mv.z);
          float pulse = 0.45 + 0.55 * sin(uTime * 1.2 + aPhase * 4.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (120.0 / depth), 8.0, 52.0);
          vAlpha = pulse * smoothstep(2.2, 5.5, depth) * 0.2;
          vSlot = aSlot;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying float vAlpha;
        varying float vSlot;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;
          float disc = smoothstep(0.49, 0.24, r) * 0.72;
          float rim = exp(-pow((r - 0.38) * 14.0, 2.0)) * 0.35;
          vec3 col = mix(uColorA, uColorB, vSlot);
          gl_FragColor = vec4(col, (disc + rim) * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.bokehPoints = new THREE.Points(geom, mat);
    this.bokehPoints.frustumCulled = false;
    this.group.add(this.bokehPoints);
  }

  _buildShootingStars(meteorCount = 5) {
    this.meteors = [];
    const segs = 34;
    for (let m = 0; m < meteorCount; m++) {
      const positions = new Float32Array(segs * 3);
      const prog = new Float32Array(segs);
      for (let i = 0; i < segs; i++) prog[i] = i / (segs - 1);

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geom.setAttribute('aProg', new THREE.BufferAttribute(prog, 1));

      const uniforms = {
        uOpacity: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      };

      const mat = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: /* glsl */ `
          attribute float aProg;
          uniform float uPixelRatio;
          varying float vProg;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp((0.4 + pow(aProg, 2.1) * 1.75) * uPixelRatio * (132.0 / max(4.0, -mv.z)), 1.2, 22.0);
            vProg = aProg;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          varying float vProg;
          void main() {
            if (uOpacity <= 0.005) discard;
            vec2 uv = gl_PointCoord - 0.5;
            float r = length(uv);
            if (r > 0.5) discard;
            float core = exp(-r * r * 28.0);
            vec3 col = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.99, 0.96), pow(vProg, 1.5));
            gl_FragColor = vec4(col * 1.15, core * pow(vProg, 1.75) * uOpacity);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const pts = new THREE.Points(geom, mat);
      pts.frustumCulled = false;
      this.group.add(pts);

      this.meteors.push({
        pts,
        uniforms,
        segs,
        cooldown: 0.9 + m * 1.45,
        elapsed: 0,
        duration: 1.0,
        active: false,
        start: new THREE.Vector3(),
        dir: new THREE.Vector3(),
      });
    }
  }

  _updateMeteors(dt) {
    for (const m of this.meteors) {
      if (!m.active) {
        m.cooldown -= dt;
        m.uniforms.uOpacity.value = 0;
        if (m.cooldown <= 0) {
          m.active = true;
          m.elapsed = 0;
          m.duration = 0.78 + Math.random() * 0.45;
          const fromRight = Math.random() < 0.65;
          m.start.set(
            fromRight ? 2 + Math.random() * 13 : -2 - Math.random() * 13,
            5.8 + Math.random() * 5.2,
            -11 - Math.random() * 7
          );
          m.dir.set(fromRight ? -12.5 : 12.5, -4.6 - Math.random() * 2.4, 0);
        }
        continue;
      }

      m.elapsed += dt;
      const p = m.elapsed / m.duration;
      if (p >= 1) {
        m.active = false;
        m.uniforms.uOpacity.value = 0;
        m.cooldown = 1.6 + Math.random() * 3.0;
        continue;
      }

      const posAttr = m.pts.geometry.getAttribute('position');
      const arr = posAttr.array;
      const tailSpan = 0.34;
      for (let i = 0; i < m.segs; i++) {
        const frac = i / (m.segs - 1);
        const t = Math.max(0, p - (1 - frac) * tailSpan);
        arr[i * 3] = m.start.x + m.dir.x * t;
        arr[i * 3 + 1] = m.start.y + m.dir.y * t;
        arr[i * 3 + 2] = m.start.z;
      }
      posAttr.needsUpdate = true;

      const env = p < 0.16 ? p / 0.16 : Math.pow(1 - (p - 0.16) / 0.84, 1.25);
      m.uniforms.uOpacity.value = env * 0.98;
    }
  }

  setTheme(theme) {
    this.fireflyUniforms.uColorA.value.set(theme.accentWarm || '#ffe6a8');
    this.fireflyUniforms.uColorB.value.set(theme.ribbonGlow || '#f4a6f8');
    this.bokehUniforms.uColorA.value.set(theme.floorNear || '#ffdff4');
    this.bokehUniforms.uColorB.value.set(theme.floorMid || '#c8a8ff');
  }

  setPixelRatio(pr) {
    this.snowUniforms.uPixelRatio.value = pr;
    this.starUniforms.uPixelRatio.value = pr;
    this.fireflyUniforms.uPixelRatio.value = pr;
    this.bokehUniforms.uPixelRatio.value = pr;
    this.meteors.forEach((m) => {
      m.uniforms.uPixelRatio.value = pr;
    });
  }

  update(time, dt, weights, settings) {
    const snowOn = Boolean(settings.showSnow);
    this.snowPoints.visible = snowOn;
    this.fireflyPoints.visible = snowOn;
    this.bokehPoints.visible = snowOn;
    this.meteors.forEach((m) => {
      m.pts.visible = snowOn;
    });

    this.snowUniforms.uTime.value = time;
    this.snowUniforms.uDensity.value = settings.stardustDensity;

    this.starUniforms.uTime.value = time;
    this.starUniforms.uDensity.value = settings.stardustDensity;
    this.starUniforms.uBoost.value = (0.68 + weights.y * 0.72) * settings.nebulaBrightness * 0.82;
    this.starPoints.rotation.y = time * 0.022;

    this.fireflyUniforms.uTime.value = time;
    this.fireflyUniforms.uDensity.value = settings.stardustDensity;

    this.bokehUniforms.uTime.value = time;
    this.bokehUniforms.uDensity.value = settings.stardustDensity;

    if (snowOn) this._updateMeteors(dt);
  }
}
