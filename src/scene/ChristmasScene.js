import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import { THEMES, MODES, CAMERA_PRESETS } from '../config/presets.js';
import { TreeParticles } from './TreeParticles.js';
import { SpiralRibbon } from './SpiralRibbon.js';
import { TreeOrnaments } from './TreeOrnaments.js';
import { SnowAndSparkles } from './SnowAndSparkles.js';
import { PhotoOrbs } from './PhotoOrbs.js';
import { AuroraEnvironment } from './AuroraEnvironment.js';
import { FireworksSystem } from './FireworksSystem.js?v=g6';
import { IntroDirector } from './IntroDirector.js';

const MODE_INDEX = { tree: 0, scatter: 1, snowRing: 2, heart: 3 };

function detectDeviceTier() {
  const minDim = Math.min(window.innerWidth, window.innerHeight);
  const isTouch = navigator.maxTouchPoints > 0;
  if (window.innerWidth < 768 || (isTouch && minDim < 560)) return 'mobile';
  if (isTouch && window.innerWidth <= 1180) return 'tablet';
  return 'desktop';
}

export class ChristmasScene {
  constructor(canvas, settings, callbacks = {}) {
    this.canvas = canvas;
    this.settings = settings;
    this.callbacks = callbacks;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.tier = detectDeviceTier();
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.tier === 'mobile' ? 1.75 : 2);

    this.clock = new THREE.Clock();
    this.elapsed = 0;

    this.weights = new THREE.Vector4(1, 0, 0, 0);
    this.targetWeights = new THREE.Vector4(1, 0, 0, 0);
    this.swirlPulse = 0;

    this.camTransition = {
      active: false,
      targetPos: new THREE.Vector3(0, 1.3, 21.8),
      targetLook: new THREE.Vector3(0, 0.15, 0),
    };

    this.gestureOrbit = { targetAzimuth: 0, targetPolar: 0, active: false };
    this._gesturePerfMode = false;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-10, -10);
    this._pointerDownPos = { x: 0, y: 0 };

    this._initRenderer();
    this._initScene();
    this._initBackdrop();
    this._initLights();
    this._initPostProcessing();
    this._initEntities();
    this._bindEvents();

    this.applyTheme(settings.theme, false);
    this.setMode(settings.mode, true);
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#04030c', 0.015);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const fov = this.width < 768 ? 52 : 42;
    this.camera = new THREE.PerspectiveCamera(fov, this.width / this.height, 0.1, 150);
    this.camera.position.set(0, 1.3, this.width < 768 ? 24.6 : 21.8);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 8.0;
    this.controls.maxDistance = 42.0;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.minPolarAngle = Math.PI * 0.16;
    this.controls.target.set(0, 0.15, 0);

    this.controls.addEventListener('start', () => {
      this.camTransition.active = false;
    });
  }

  _initBackdrop() {
    this.bgUniforms = {
      uInner: { value: new THREE.Color('#130926') },
      uOuter: { value: new THREE.Color('#03020a') },
      uTime: { value: 0 },
    };
    this.bgTargetInner = new THREE.Color('#130926');
    this.bgTargetOuter = new THREE.Color('#03020a');

    const bgGeo = new THREE.SphereGeometry(84, 32, 24);
    const bgMat = new THREE.ShaderMaterial({
      uniforms: this.bgUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uInner;
        uniform vec3 uOuter;
        varying vec3 vDir;
        void main() {
          float horizonGlow = exp(-pow(vDir.y * 2.2, 2.0)) * 0.7;
          float centerGlow = smoothstep(-0.35, 0.65, -abs(vDir.y)) * 0.34;
          vec3 col = mix(uOuter, uInner, clamp(horizonGlow + centerGlow, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.backdrop = new THREE.Mesh(bgGeo, bgMat);
    this.scene.add(this.backdrop);
  }

  _initLights() {
    const ambient = new THREE.AmbientLight('#c2c8e8', 0.68);
    const warmKey = new THREE.PointLight('#ffe0a8', 3.5, 36, 1.4);
    warmKey.position.set(5, 6, 8);

    const coolRim = new THREE.PointLight('#a6a8ff', 2.2, 36, 1.5);
    coolRim.position.set(-7, 3, -6);

    const coreLight = new THREE.PointLight('#ffdfca', 2.6, 20, 1.7);
    coreLight.position.set(0, 1.2, 0);

    const baseWarmLight = new THREE.PointLight('#ffb8d6', 2.8, 14, 1.8);
    baseWarmLight.position.set(0, -3.5, 1.8);

    this.scene.add(ambient, warmKey, coolRim, coreLight, baseWarmLight);
  }

  _initPostProcessing() {
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      this.settings.bloomIntensity,
      0.52,
      0.5
    );
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
  }

  _initEntities() {
    this.rig = new THREE.Group();
    this.rig.position.y = 0.9;
    this.scene.add(this.rig);

    const isMobile = this.tier === 'mobile';
    const treeCount = this.tier === 'mobile' ? 24000 : this.tier === 'tablet' ? 36000 : 52000;

    this.auroraEnv = new AuroraEnvironment(this.tier);
    this.fireworks = new FireworksSystem(
      {
        onBurst: (type, userTriggered) => this.callbacks.onFireworkBurst?.(type, userTriggered),
      },
      isMobile
    );
    this.introDirector = new IntroDirector({
      onIntroStart: () => {
        this.rig.rotation.set(0, 0, 0);
        this.setMode('tree', true);
        this.applyCameraPreset('classic');
        this.callbacks.onIntroStart?.();
      },
      onCodeLines: (count) => this.callbacks.onIntroCodeLines?.(count),
      onMilestone: (name) => {
        if (this.settings.showFireworks || name === 'opening' || name === 'climax') {
          this.fireworks.launchSalvo(
            name,
            this.settings.fireworkText,
            this.settings.cameraPreset === 'panorama',
            this.settings.fireworkScale ?? 1.25,
            false
          );
        }
      },
      onIntroComplete: (skipped) => this.callbacks.onIntroComplete?.(skipped),
    });

    this.treeParticles = new TreeParticles(treeCount);
    this.spiralRibbon = new SpiralRibbon(isMobile);
    this.treeOrnaments = new TreeOrnaments(isMobile);
    this.photoOrbs = new PhotoOrbs();
    this.snowAndSparkles = new SnowAndSparkles(this.tier);

    this.scene.add(this.auroraEnv.group);
    this.scene.add(this.fireworks.group);
    this.rig.add(this.introDirector.group);
    this.rig.add(this.treeParticles.group);
    this.rig.add(this.spiralRibbon.group);
    this.rig.add(this.treeOrnaments.group);
    this.rig.add(this.photoOrbs.group);
    this.scene.add(this.snowAndSparkles.group);
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this._onPointerMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._updateHover();
    };

    this._onPointerDown = (e) => {
      this._pointerDownPos.x = e.clientX;
      this._pointerDownPos.y = e.clientY;
    };

    this._onPointerUp = (e) => {
      const dist = Math.hypot(e.clientX - this._pointerDownPos.x, e.clientY - this._pointerDownPos.y);
      if (dist > 8) return;
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      const hitIdx = this._pickOrbIndex();
      if (hitIdx >= 0) {
        this.selectPhotoWithTether(hitIdx);
      } else if (!this.introDirector.active && this.pointer.y > -0.25) {
        const allowFirework = this.callbacks.onUserSkyClick?.();
        if (allowFirework !== false) {
          this._launchSkyClickFirework();
        }
      }
    };

    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
  }

  _pickOrbIndex() {
    if (!this.settings.showPhotoOrbs || this.photoOrbs.pickables.length === 0) return -1;
    const visiblePickables = this.photoOrbs.pickables.filter((s) => s.visible);
    if (visiblePickables.length === 0) return -1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(visiblePickables, false);
    if (hits.length > 0) {
      return hits[0].object.userData.photoIndex ?? -1;
    }
    return -1;
  }

  _updateHover() {
    const idx = this._pickOrbIndex();
    this.photoOrbs.hoveredIndex = idx;
    this.canvas.style.cursor = idx >= 0 ? 'pointer' : 'grab';
  }

  selectPhotoWithTether(photoIndex, fromGesture = false) {
    if (photoIndex < 0 || photoIndex >= this.photoOrbs.orbs.length) return;
    this.photoOrbs.focusedIndex = photoIndex;

    const targetOrb = this.photoOrbs.orbs[photoIndex];
    if (targetOrb?.sprite?.visible) {
      const originWorld = fromGesture
        ? new THREE.Vector3(4.5, -3.2, 6.5)
        : new THREE.Vector3(0, -4.4, 5.2);
      const localStart = this.rig.worldToLocal(originWorld.clone());
      this.photoOrbs.fireTether(photoIndex, localStart);
    }

    if (this.callbacks.onPhotoSelect) {
      window.setTimeout(() => {
        this.callbacks.onPhotoSelect(photoIndex);
      }, targetOrb?.sprite?.visible ? 260 : 40);
    }
  }

  selectClosestPhoto(fromGesture = false) {
    const idx = this.photoOrbs.getClosestVisibleOrbIndex(this.camera);
    if (idx >= 0) {
      this.selectPhotoWithTether(idx, fromGesture);
    }
  }

  clearFocusedPhoto() {
    this.photoOrbs.focusedIndex = -1;
  }

  setPhotos(photos) {
    this.photoOrbs.setPhotos(photos);
  }

  _launchSkyClickFirework() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const skyPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 6.8);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(skyPlane, hit)) {
      const tx = THREE.MathUtils.clamp(hit.x, -14, 14);
      const ty = THREE.MathUtils.clamp(hit.y, 1.2, 9.2);
      const s = this.settings.fireworkScale ?? 1.25;
      const roll = Math.random();
      const type =
        roll < 0.32
          ? 'willow'
          : roll < 0.56
            ? 'chrysanthemum'
            : roll < 0.74
              ? 'crackle'
              : roll < 0.84
                ? 'doubleRing'
                : roll < 0.9
                  ? 'heart'
                  : roll < 0.95
                    ? 'star'
                    : 'gift';
      const isShaped = type === 'gift' || type === 'star' || type === 'heart';
      this.fireworks.launchRocket({
        targetX: tx,
        targetY: ty,
        targetZ: -6.8,
        type,
        scale: (isShaped ? 1.48 : 1.28 + Math.random() * 0.25) * s,
        userTriggered: true,
      });

      // Companion side burst for extra lush sky-click delight!
      if (!isShaped && this.tier !== 'mobile') {
        const compX = THREE.MathUtils.clamp(tx + (tx > 0 ? -3.4 : 3.4), -13.5, 13.5);
        this.fireworks.launchRocket({
          targetX: compX,
          targetY: THREE.MathUtils.clamp(ty + 1.1, 2.0, 9.4),
          targetZ: -7.8,
          type: type === 'willow' ? 'chrysanthemum' : 'willow',
          scale: 1.05 * s,
          delay: 0.18,
          userTriggered: true,
        });
      }
    }
  }

  startIntro() {
    this.fireworks.clear();
    this.introDirector.start();
  }

  skipIntro() {
    this.introDirector.skip();
  }

  launchFireworkSalvo(preset = 'celebrate', userTriggered = true) {
    this.fireworks.launchSalvo(
      preset,
      this.settings.fireworkText,
      this.settings.cameraPreset === 'panorama',
      this.settings.fireworkScale ?? 1.25,
      userTriggered
    );
  }

  applyTheme(themeId, syncBloomStrength = true) {
    const theme = THEMES[themeId] || THEMES.nebulaViolet;
    this.auroraEnv.setTheme(theme);
    this.treeParticles.setTheme(theme);
    this.spiralRibbon.setTheme(theme);
    this.treeOrnaments.setTheme(theme);
    this.snowAndSparkles.setTheme(theme);
    this.bgTargetInner.set(theme.bgInner);
    this.bgTargetOuter.set(theme.bgOuter);
    this.scene.fog.color.set(theme.fogColor);
    this.bloomPass.radius = theme.bloomRadius;
    this.bloomPass.threshold = theme.bloomThreshold;
    if (syncBloomStrength && typeof theme.bloomStrength === 'number') {
      this.settings.bloomIntensity = theme.bloomStrength;
    }
  }

  setMode(modeId, instant = false) {
    const idx = MODE_INDEX[modeId] ?? 0;
    this.targetWeights.set(
      idx === 0 ? 1 : 0,
      idx === 1 ? 1 : 0,
      idx === 2 ? 1 : 0,
      idx === 3 ? 1 : 0
    );

    if (instant) {
      this.weights.copy(this.targetWeights);
      this.swirlPulse = 0;
    } else {
      this.swirlPulse = modeId === 'scatter' ? 1.15 : -1.05;
      const modeCfg = MODES[modeId];
      if (modeCfg?.camera) {
        const zScale = this.width < 768 ? 1.24 : 1.0;
        this.camTransition.targetPos.set(
          modeCfg.camera.pos[0],
          modeCfg.camera.pos[1],
          modeCfg.camera.pos[2] * zScale
        );
        this.camTransition.targetLook.set(...modeCfg.camera.target);
        this.camTransition.active = true;
      }
    }
  }

  applyCameraPreset(presetId) {
    const preset = CAMERA_PRESETS[presetId] || CAMERA_PRESETS.classic;
    const zScale = this.width < 768 ? 1.22 : 1.0;
    this.camTransition.targetPos.set(preset.pos[0], preset.pos[1], preset.pos[2] * zScale);
    this.camTransition.targetLook.set(...preset.target);
    this.camTransition.active = true;
  }

  clearAutoFireworks() {
    this.fireworks.clearAuto();
  }

  setGesturePerfMode(active) {
    const next = Boolean(active);
    if (this._gesturePerfMode === next) return;
    this._gesturePerfMode = next;
    // Cap WebGL DPR while camera AI runs on phones/tablets — frees ~2.5-3x GPU fill rate!
    if (this.tier === 'mobile' || this.tier === 'tablet') {
      this.resize();
    }
  }

  setGesturePan(normX, normY, active) {
    this.gestureOrbit.active = active;
    if (active) {
      this.gestureOrbit.targetAzimuth = normX * 1.35;
      this.gestureOrbit.targetPolar = normY * 0.55;
    }
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const tierCap =
      this.tier === 'mobile'
        ? this._gesturePerfMode
          ? 1.0
          : 1.75
        : this.tier === 'tablet'
          ? this._gesturePerfMode
            ? 1.25
            : 2
          : 2;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, tierCap);

    this.camera.fov = this.width < 768 ? 52 : 42;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(this.width, this.height, false);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.width, this.height);
    this.bloomPass.setSize(this.width, this.height);

    this.auroraEnv.setPixelRatio(this.pixelRatio);
    this.fireworks.setPixelRatio(this.pixelRatio);
    this.introDirector.setPixelRatio(this.pixelRatio);
    this.treeParticles.setPixelRatio(this.pixelRatio);
    this.spiralRibbon.setPixelRatio(this.pixelRatio);
    this.treeOrnaments.setPixelRatio(this.pixelRatio);
    this.snowAndSparkles.setPixelRatio(this.pixelRatio);
    this.photoOrbs.setPixelRatio(this.pixelRatio);
  }

  update() {
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    const morphSpeed = Math.min(1, dt * 2.9);
    this.weights.lerp(this.targetWeights, morphSpeed);
    this.swirlPulse = THREE.MathUtils.lerp(this.swirlPulse, 0, Math.min(1, dt * 2.6));

    const bgLerp = Math.min(1, dt * 3.5);
    this.bgUniforms.uInner.value.lerp(this.bgTargetInner, bgLerp);
    this.bgUniforms.uOuter.value.lerp(this.bgTargetOuter, bgLerp);

    this.bloomPass.strength = this.settings.bloomIntensity;

    const introState = this.introDirector.update(dt, this.spiralRibbon.curve);
    this.callbacks.onMerryReveal?.(introState.merryReveal);

    const spinGate = introState.introActive ? THREE.MathUtils.smoothstep(introState.particleMorphPhase, 1.35, 2.0) : 1.0;
    const baseSpin = this.weights.y > 0.5 ? 0.08 : 0.2;
    this.rig.rotation.y += dt * baseSpin * this.settings.rotationSpeed * spinGate;

    if (this.gestureOrbit.active) {
      this.rig.rotation.y += this.gestureOrbit.targetAzimuth * dt * 1.15;
      this.rig.rotation.x = THREE.MathUtils.lerp(
        this.rig.rotation.x,
        this.gestureOrbit.targetPolar * 0.24,
        Math.min(1, dt * 6.0)
      );
    } else {
      this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, 0, Math.min(1, dt * 3.5));
    }

    if (this.camTransition.active) {
      const camLerp = Math.min(1, dt * 3.0);
      this.camera.position.lerp(this.camTransition.targetPos, camLerp);
      this.controls.target.lerp(this.camTransition.targetLook, camLerp);
      if (
        this.camera.position.distanceTo(this.camTransition.targetPos) < 0.04 &&
        this.controls.target.distanceTo(this.camTransition.targetLook) < 0.04
      ) {
        this.camTransition.active = false;
      }
    }

    this.controls.update();

    this.auroraEnv.update(this.elapsed, dt, this.settings);
    this.fireworks.update(this.elapsed, dt, this.settings, introState.introActive);
    this.treeParticles.update(
      this.elapsed,
      dt,
      this.weights,
      this.swirlPulse,
      this.settings,
      introState.particleMorphPhase,
      introState.particleVisibility
    );
    this.spiralRibbon.update(this.elapsed, this.weights, this.settings, introState.weaveProgress);
    this.treeOrnaments.update(
      this.elapsed,
      dt,
      this.weights,
      this.settings,
      introState.treeDecorReveal,
      introState.starReveal
    );
    this.photoOrbs.update(this.elapsed, dt, this.weights, this.settings, introState.treeDecorReveal);
    this.snowAndSparkles.update(this.elapsed, dt, this.weights, this.settings);

    this.composer.render();
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
