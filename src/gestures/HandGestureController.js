// Ultra-Responsive, Zero-Stall 3D Hand Gesture Controller powered by MediaPipe Hands (v6)
// Engineered for instant "follow-your-hand" responsiveness on Phones, Tablets & Desktops:
//   1) ZERO per-frame getImageData/putImageData GPU stalls! Uses pure GPU drawImage + periodic
//      16x12 ambient luma probe (once every 1.5s) with hardware ctx.filter boost in dim rooms.
//   2) Proper 3-tier calibration (`phone` | `tablet` | `desktop`):
//      - Phone & Tablet use blazing-fast Lite model (`modelComplexity: 0`) at ~18–28fps.
//      - Desktop uses Full model (`modelComplexity: 1`) at ~30fps directly on video frames.
//   3) Real-time MILLISECOND hold gate (140ms mode switch, 220ms firework, 260ms OK photo)
//      + 420ms mode cooldown + knuckle-ratio 3D hysteresis: instant feel with ZERO flicker!
//   4) Snappy 1:1 open-palm orbit pan + guaranteed onResults re-binding across stop()/start().

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const MEDIAPIPE_BASES = [
  './vendor/mediapipe-hands',
  'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240',
  'https://fastly.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240',
  'https://unpkg.com/@mediapipe/hands@0.4.1675469240',
];

const GESTURE_SHORT = {
  fist: '握拳',
  open: '张手',
  ok: 'OK',
  peace: '比耶',
  point: '指天',
};

const GESTURE_LABELS = {
  fist: '✓ 握拳 · 聚拢星树',
  open: '✓ 张手 · 漫天星河',
  ok: '✓ OK · 拾取照片',
  peace: '✓ 比耶 · 星光爱心',
  point: '✓ 指天 · 绽放烟花',
};

const HOLD_REQUIRED_MS = {
  fist: 140,
  open: 140,
  peace: 150,
  point: 220,
  ok: 260,
};

function detectDeviceTier() {
  const ua = navigator.userAgent || '';
  const minSide = Math.min(window.innerWidth || 0, window.innerHeight || 0);
  const ipadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const uaPhone = /iPhone|iPod|Mobile/i.test(ua) && !/iPad|Tablet/i.test(ua);
  const uaTablet = /iPad|Tablet|Pad/i.test(ua) || ipadOS;
  const touch = navigator.maxTouchPoints > 0;

  if (uaPhone || (touch && minSide > 0 && minSide < 600)) return 'phone';
  if (uaTablet || (touch && minSide >= 600 && minSide <= 1180)) return 'tablet';
  return 'desktop';
}

function isInAppWebView() {
  const ua = navigator.userAgent || '';
  return /MicroMessenger|QQ\/|Weibo|BytedanceWebview|Aweme|Douyin/i.test(ua);
}

function withTimeout(promise, ms, errMsg) {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(errMsg)), ms);
    }),
  ]);
}

function loadScriptWithTimeout(src, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-mp-src="${src}"]`);
    if (existing) {
      if (window.Hands) {
        resolve();
        return;
      }
      existing.remove();
    }

    const script = document.createElement('script');
    script.src = src;
    script.dataset.mpSrc = src;
    if (src.startsWith('http')) script.crossOrigin = 'anonymous';
    const timer = setTimeout(() => {
      script.remove();
      reject(new Error('Script load timeout'));
    }, timeoutMs);

    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    script.onerror = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error(`Failed to load ${src}`));
    };
    document.head.appendChild(script);
  });
}

function dist3D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

function dist2DAspect(a, b, aspect = 1) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

export class HandGestureController {
  constructor(videoEl, canvasEl, callbacks = {}) {
    this.videoEl = videoEl;
    this.canvasEl = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.callbacks = callbacks;

    this.deviceTier = detectDeviceTier();
    this.isMobileOrTablet = this.deviceTier !== 'desktop';
    this.facingMode = 'user';
    this.videoAspect = 4 / 3;

    // Pure GPU offscreen canvas (NO full-frame getImageData readback!)
    this._offCanvas = document.createElement('canvas');
    this._offCtx = this._offCanvas.getContext('2d');
    this._supportsCanvasFilter = Boolean(this._offCtx && typeof this._offCtx.filter === 'string');

    // Tiny 16x12 ambient luma probe canvas sampled once every 1.5s (<0.05ms, zero stall!)
    this._lumaCanvas = document.createElement('canvas');
    this._lumaCanvas.width = 16;
    this._lumaCanvas.height = 12;
    this._lumaCtx = this._lumaCanvas.getContext('2d', { willReadFrequently: true });
    this._lastLumaProbeAt = 0;
    this._dimFilter = 'none';

    this._lockedVideoW = 0;
    this._lockedVideoH = 0;

    this.active = false;
    this._starting = false;
    this._sessionId = 0;
    this.stream = null;
    this.hands = null;
    this.rafId = null;
    this.processing = false;
    this.lastSendAt = 0;
    // Fast native cadence: ~33fps desktop, ~28fps tablet, ~22fps phone
    this.minIntervalMs = this.deviceTier === 'phone' ? 44 : this.deviceTier === 'tablet' ? 35 : 30;
    this.assetBase = MEDIAPIPE_BASES[0];
    this._consecutiveErrors = 0;

    // Snappy tracking + millisecond-based hold gate
    this.smoothed2D = null;
    this.smoothed3D = null;
    this.prevPalm2D = null;
    this.smoothPanX = 0;
    this.smoothPanY = 0;
    this.lastRawGesture = 'none';

    this.holdGesture = 'none';
    this.holdMs = 0;
    this.holdFired = false;
    this.lastResultAt = 0;

    this.committedMode = 'none';
    this.lastHandSeenAt = 0;
    this.lastModeSwitchTime = -10000;
    this.lastPhotoTriggerTime = -10000;
    this.lastFireworkTriggerTime = -10000;
    this._lastBadgeText = '';

    this._onVisibility = () => {
      if (!this.active) return;
      if (document.hidden) {
        this.callbacks.onPan?.(0, 0, false);
      } else if (this.videoEl.paused && this.stream) {
        this.videoEl.play().catch(() => {});
      }
    };
    this._onOrientation = () => {
      if (this.active) {
        setTimeout(() => this._syncVideoDimensions(true), 320);
      }
    };
  }

  _setBadge(text) {
    if (text === this._lastBadgeText) return;
    this._lastBadgeText = text;
    this.callbacks.onGestureBadge?.(text);
  }

  syncSceneMode(sceneMode) {
    if (sceneMode === 'tree') this.committedMode = 'fist';
    else if (sceneMode === 'scatter') this.committedMode = 'open';
    else if (sceneMode === 'heart') this.committedMode = 'peace';
    else this.committedMode = 'none';
  }

  _resetTrackingState() {
    this.smoothed2D = null;
    this.smoothed3D = null;
    this.prevPalm2D = null;
    this.smoothPanX = 0;
    this.smoothPanY = 0;
    this.lastRawGesture = 'none';
    this.holdGesture = 'none';
    this.holdMs = 0;
    this.holdFired = false;
    this.lastResultAt = 0;
  }

  async _ensureMediaPipe() {
    if (window.Hands && this.assetBase) return;
    let loaded = false;
    for (const base of MEDIAPIPE_BASES) {
      try {
        const timeout = base.startsWith('.') ? 5000 : 10000;
        await loadScriptWithTimeout(`${base}/hands.js`, timeout);
        if (window.Hands) {
          this.assetBase = base;
          loaded = true;
          break;
        }
      } catch {
        // Try next mirror
      }
    }
    if (!loaded) {
      throw new Error('手势识别脚本加载失败，请确认网络连接后重试');
    }
  }

  async _openCameraStream() {
    const idealW = this.deviceTier === 'desktop' ? 640 : 480;
    const idealH = this.deviceTier === 'desktop' ? 480 : 360;

    const attempts = [
      {
        video: {
          facingMode: { ideal: this.facingMode },
          width: { ideal: idealW },
          height: { ideal: idealH },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      },
      { video: { facingMode: this.facingMode }, audio: false },
      { video: true, audio: false },
    ];

    let lastErr;
    for (const constraints of attempts) {
      try {
        return await withTimeout(
          navigator.mediaDevices.getUserMedia(constraints),
          12000,
          '等待摄像头授权超时，请允许浏览器访问相机后重试'
        );
      } catch (err) {
        lastErr = err;
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          throw new Error('摄像头权限被拒绝，请在浏览器地址栏或系统设置中允许相机权限');
        }
      }
    }
    if (isInAppWebView()) {
      throw new Error('微信/内置浏览器限制摄像头权限，请点击右上角选择「在 Safari / 系统浏览器中打开」');
    }
    throw new Error(
      lastErr?.name === 'NotFoundError'
        ? '未检测到可用摄像头'
        : `无法打开摄像头（${lastErr?.message || '请检查相机是否被占用'}）`
    );
  }

  _syncVideoDimensions(force = false) {
    const vw = this.videoEl.videoWidth || 480;
    const vh = this.videoEl.videoHeight || 360;
    if (
      !force &&
      Math.abs(vw - this._lockedVideoW) < 12 &&
      Math.abs(vh - this._lockedVideoH) < 12
    ) {
      return;
    }
    this._lockedVideoW = vw;
    this._lockedVideoH = vh;
    this.canvasEl.width = vw;
    this.canvasEl.height = vh;

    // Compact inference frame: 256px phone, 384px tablet, 480px desktop (MediaPipe resizes internally to 192/224!)
    const maxSide = this.deviceTier === 'phone' ? 256 : this.deviceTier === 'tablet' ? 384 : 480;
    const scale = Math.min(1, maxSide / Math.max(vw, vh));
    const offW = Math.max(160, Math.round(vw * scale));
    const offH = Math.max(120, Math.round(vh * scale));
    this._offCanvas.width = offW;
    this._offCanvas.height = offH;
    this.videoAspect = vw / Math.max(1, vh);

    this.callbacks.onVideoReady?.({
      width: vw,
      height: vh,
      aspect: this.videoAspect,
      facingMode: this.facingMode,
    });
  }

  _probeAmbientLight(now) {
    if (!this._supportsCanvasFilter || now - this._lastLumaProbeAt < 1500) return;
    this._lastLumaProbeAt = now;
    try {
      this._lumaCtx.drawImage(this.videoEl, 0, 0, 16, 12);
      const d = this._lumaCtx.getImageData(0, 0, 16, 12).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) {
        sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      }
      const avgLuma = sum / (16 * 12);
      if (avgLuma > 4 && avgLuma < 72) {
        this._dimFilter = 'brightness(1.58) contrast(1.22)';
      } else if (avgLuma >= 72 && avgLuma < 106) {
        this._dimFilter = 'brightness(1.30) contrast(1.12)';
      } else {
        this._dimFilter = 'none';
      }
    } catch {
      this._dimFilter = 'none';
    }
  }

  _captureInputFrame(now = performance.now()) {
    if (this.videoEl.readyState < 2) return this.videoEl;

    this._probeAmbientLight(now);
    const needsBoost = this._supportsCanvasFilter && this._dimFilter !== 'none';
    const vw = this.videoEl.videoWidth || 480;
    const vh = this.videoEl.videoHeight || 360;
    const needsDownscale =
      this.deviceTier === 'phone' || (this.deviceTier === 'tablet' && Math.max(vw, vh) > 480);

    // Zero-copy fast path on desktop & normal-light tablets!
    if (!needsBoost && !needsDownscale) {
      return this.videoEl;
    }

    const w = this._offCanvas.width;
    const h = this._offCanvas.height;
    if (w > 0 && h > 0 && this._offCtx) {
      // Pure GPU drawImage + optional GPU ctx.filter (0ms CPU readback stall!)
      if (this._supportsCanvasFilter) {
        this._offCtx.filter = needsBoost ? this._dimFilter : 'none';
      }
      this._offCtx.drawImage(this.videoEl, 0, 0, w, h);
      return this._offCanvas;
    }
    return this.videoEl;
  }

  async _initHandsEngine(sessionId) {
    if (this.hands) {
      // CRITICAL: always re-bind onResults to the active session when reusing MediaPipe!
      this.hands.onResults((results) => {
        if (this._sessionId === sessionId && this.active) this._onResults(results);
      });
      return;
    }
    const base = this.assetBase;
    const hands = new window.Hands({
      locateFile: (file) => `${base}/${file}`,
    });
    const isDesktop = this.deviceTier === 'desktop';
    const isPhone = this.deviceTier === 'phone';
    hands.setOptions({
      maxNumHands: 1,
      // Phone & Tablet run ultra-fast Lite (0) for 20-30fps instant tracking; Desktop runs Full (1)
      modelComplexity: isDesktop ? 1 : 0,
      minDetectionConfidence: isPhone ? 0.40 : isDesktop ? 0.56 : 0.46,
      minTrackingConfidence: isPhone ? 0.38 : isDesktop ? 0.52 : 0.44,
    });
    hands.onResults((results) => {
      if (this._sessionId === sessionId && this.active) this._onResults(results);
    });

    if (typeof hands.initialize === 'function') {
      await withTimeout(
        hands.initialize(),
        18000,
        isInAppWebView()
          ? '内置浏览器不支持手势引擎，请点右上角用 Safari / Chrome 系统浏览器打开'
          : '手势识别模型初始化超时，请刷新页面或改用系统浏览器重试'
      );
    }

    if (this._sessionId !== sessionId) {
      try {
        hands.close?.();
      } catch {
        // ignore
      }
      return;
    }
    this.hands = hands;
  }

  async start() {
    if (this.active || this._starting) return;
    this._starting = true;
    const sessionId = ++this._sessionId;
    this._resetTrackingState();
    this.committedMode = 'none';
    this._lastLumaProbeAt = 0;
    this._dimFilter = 'none';

    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          '手机/平板启用摄像头手势需要 HTTPS 安全连接：请用公网地址或电脑端「分享扫码」打开'
        );
      }

      this.videoEl.setAttribute('playsinline', '');
      this.videoEl.setAttribute('webkit-playsinline', '');
      this.videoEl.muted = true;
      this.videoEl.autoplay = true;

      this._setBadge('1/3 开启相机…');
      this.stream = await this._openCameraStream();
      if (this._sessionId !== sessionId) {
        this._stopStream();
        return;
      }

      this.videoEl.srcObject = this.stream;
      await new Promise((resolve) => {
        if (this.videoEl.readyState >= 1 && this.videoEl.videoWidth > 0) {
          resolve();
          return;
        }
        const onMeta = () => {
          this.videoEl.removeEventListener('loadedmetadata', onMeta);
          resolve();
        };
        this.videoEl.addEventListener('loadedmetadata', onMeta, { once: true });
        setTimeout(resolve, 2000);
      });

      await withTimeout(this.videoEl.play(), 5000, '相机视频预览启动超时，请重试');
      this._syncVideoDimensions(true);
      if (this._sessionId !== sessionId) return;

      this._setBadge('2/3 加载模型…');
      await this._ensureMediaPipe();
      if (this._sessionId !== sessionId) return;

      this._setBadge('3/3 启动手势引擎…');
      await this._initHandsEngine(sessionId);
      if (this._sessionId !== sessionId || !this.hands) return;

      const warmupFrame = this._captureInputFrame(performance.now());
      await withTimeout(
        this.hands.send({ image: warmupFrame }),
        15000,
        '手势识别引擎预热超时，请关闭后台重开或切换系统浏览器'
      );
      if (this._sessionId !== sessionId) return;

      document.addEventListener('visibilitychange', this._onVisibility);
      window.addEventListener('orientationchange', this._onOrientation);

      this.active = true;
      this._consecutiveErrors = 0;
      this.lastSendAt = performance.now();
      this._setBadge('请举手至镜头前');
      this.callbacks.onStatus?.('手势已就绪 · 握拳聚拢 / 张手散开 / 比耶爱心 / OK看图 / ☝️放烟花');
      this._loop(sessionId);
    } catch (err) {
      this._stopStream();
      if (this.hands) {
        try {
          this.hands.close?.();
        } catch {
          // ignore
        }
        this.hands = null;
      }
      throw err;
    } finally {
      this._starting = false;
    }
  }

  _stopStream() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.videoEl.srcObject = null;
  }

  async switchCamera() {
    if (!this.active) return;
    this.facingMode = this.facingMode === 'user' ? 'environment' : 'user';
    this._resetTrackingState();
    this._lastLumaProbeAt = 0;
    this._stopStream();
    try {
      this._setBadge('切换镜头…');
      this.stream = await this._openCameraStream();
      this.videoEl.srcObject = this.stream;
      await this.videoEl.play();
      this._syncVideoDimensions(true);
      this._setBadge('请举手至镜头前');
      this.callbacks.onStatus?.(this.facingMode === 'user' ? '已切换至前置摄像头' : '已切换至后置摄像头');
    } catch (err) {
      this.facingMode = 'user';
      this.callbacks.onStatus?.(err?.message || '当前设备仅支持单一摄像头');
    }
  }

  stop() {
    this._sessionId++;
    this.active = false;
    this._starting = false;
    this.processing = false;
    this._resetTrackingState();
    this.committedMode = 'none';
    this._lastBadgeText = '';
    document.removeEventListener('visibilitychange', this._onVisibility);
    window.removeEventListener('orientationchange', this._onOrientation);
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this._stopStream();
    this.ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
    this.callbacks.onPan?.(0, 0, false);
    this.callbacks.onStatus?.('');
  }

  _loop(sessionId) {
    if (!this.active || this._sessionId !== sessionId) return;
    this.rafId = requestAnimationFrame(async () => {
      const now = performance.now();
      if (
        this.active &&
        this._sessionId === sessionId &&
        !document.hidden &&
        !this.processing &&
        this.hands &&
        now - this.lastSendAt >= this.minIntervalMs &&
        this.videoEl.readyState >= 2 &&
        this.videoEl.videoWidth > 0
      ) {
        this.processing = true;
        this.lastSendAt = now;
        try {
          this._syncVideoDimensions(false);
          const frame = this._captureInputFrame(now);
          await withTimeout(this.hands.send({ image: frame }), 5000, 'frame-timeout');
          this._consecutiveErrors = 0;
        } catch {
          this._consecutiveErrors++;
          if (this._consecutiveErrors >= 6) {
            this._setBadge('识别波动，请重试');
          }
        } finally {
          this.processing = false;
        }
      }
      this._loop(sessionId);
    });
  }

  _smoothArray(target, raw, alpha) {
    if (!target || target.length !== raw.length) {
      return raw.map((p) => ({ x: p.x, y: p.y, z: p.z || 0 }));
    }
    for (let i = 0; i < raw.length; i++) {
      target[i].x += (raw[i].x - target[i].x) * alpha;
      target[i].y += (raw[i].y - target[i].y) * alpha;
      target[i].z += ((raw[i].z || 0) - target[i].z) * alpha;
    }
    return target;
  }

  // Anatomically invariant KNUCKLE RATIO (`dist(TIP, MCP) / dist(PIP, MCP)`):
  //   Straight finger: ≈ 1.85–2.25; Curled finger: ≈ 0.55–1.25 (identical even on short pinky!)
  //   Hysteresis keeps current pose rock-solid without flickering across the boundary.
  _fingerState(lm, mcpIdx, pipIdx, dipIdx, tipIdx, is3D, aspect, prevGesture = 'none') {
    const d = is3D ? dist3D : (a, b) => dist2DAspect(a, b, aspect);
    const wrist = lm[0];
    const mcp = lm[mcpIdx];
    const pip = lm[pipIdx];
    const dip = lm[dipIdx];
    const tip = lm[tipIdx];

    const mcpToPip = Math.max(1e-4, d(mcp, pip));
    const knuckleRatio = d(mcp, tip) / mcpToPip;
    const wristRatio = d(wrist, tip) / Math.max(1e-4, d(wrist, pip));

    let cosPip = 0.8;
    if (is3D) {
      const v1x = pip.x - mcp.x, v1y = pip.y - mcp.y, v1z = (pip.z || 0) - (mcp.z || 0);
      const v2x = dip.x - pip.x, v2y = dip.y - pip.y, v2z = (dip.z || 0) - (pip.z || 0);
      const l1 = Math.hypot(v1x, v1y, v1z), l2 = Math.hypot(v2x, v2y, v2z);
      if (l1 > 1e-5 && l2 > 1e-5) cosPip = (v1x * v2x + v1y * v2y + v1z * v2z) / (l1 * l2);
    } else {
      const v1x = (pip.x - mcp.x) * aspect, v1y = pip.y - mcp.y;
      const v2x = (dip.x - pip.x) * aspect, v2y = dip.y - pip.y;
      const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
      if (l1 > 1e-5 && l2 > 1e-5) cosPip = (v1x * v2x + v1y * v2y) / (l1 * l2);
    }

    const upKnuckle = prevGesture === 'open' ? 1.46 : 1.54;
    const upCos = prevGesture === 'open' ? 0.38 : 0.46;
    if (knuckleRatio > upKnuckle && wristRatio > 1.06 && cosPip > upCos) {
      return 1;
    }
    const curlKnuckle = prevGesture === 'fist' ? 1.38 : 1.32;
    if (knuckleRatio < curlKnuckle || wristRatio < 0.99) {
      return -1;
    }
    return 0;
  }

  _classifyGesture(lm2D, wlm3D = null) {
    const aspect = this.videoAspect || 1;
    const palm2D = dist2DAspect(lm2D[0], lm2D[9], aspect);
    if (palm2D < 0.055 || palm2D > 1.2) return 'none';

    const use3D = Array.isArray(wlm3D) && wlm3D.length === 21;
    const src = use3D ? wlm3D : lm2D;
    const d = use3D ? dist3D : (a, b) => dist2DAspect(a, b, aspect);
    const prev = this.lastRawGesture;

    const idx = this._fingerState(src, 5, 6, 7, 8, use3D, aspect, prev);
    const mid = this._fingerState(src, 9, 10, 11, 12, use3D, aspect, prev);
    const ring = this._fingerState(src, 13, 14, 15, 16, use3D, aspect, prev);
    const pinky = this._fingerState(src, 17, 18, 19, 20, use3D, aspect, prev);
    const upCount = [idx, mid, ring, pinky].filter((v) => v === 1).length;
    const curledCount = [idx, mid, ring, pinky].filter((v) => v === -1).length;

    const palmRef = Math.max(0.03, d(src[0], src[9]));
    const pinchRatio = d(src[4], src[8]) / palmRef;

    // 1) OK (👌): thumb tip & index tip pinched while middle + ring extended
    if (pinchRatio < 0.36 && mid === 1 && ring === 1 && pinky !== -1) {
      return 'ok';
    }

    // 2) Closed Fist (✊): all 4 fingers curled (or 3 curled + 0 extended)
    if (curledCount === 4 || (curledCount >= 3 && upCount === 0)) {
      return 'fist';
    }

    // 3) Open Palm (🖐️): 4 fingers straight (or 3 straight + 0 curled), works with fingers together!
    if (upCount === 4 || (upCount >= 3 && curledCount === 0)) {
      return 'open';
    }

    // 4) Point Up (☝️): index straight & pointing upward; middle & ring curled, pinky not extended
    if (idx === 1 && mid === -1 && ring === -1 && pinky !== 1 && lm2D[8].y < lm2D[5].y - 0.02) {
      return 'point';
    }

    // 5) Victory / Peace (✌️): index + middle straight with V-spread; ring & pinky down
    const vSpread = d(src[8], src[12]) / palmRef;
    if (idx === 1 && mid === 1 && ring !== 1 && pinky !== 1 && (ring === -1 || pinky === -1) && vSpread > 0.18) {
      return 'peace';
    }

    return 'none';
  }

  _drawSkeleton(landmarks) {
    const w = this.canvasEl.width;
    const h = this.canvasEl.height;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    if (!landmarks) return;

    const mirror = this.facingMode === 'user';
    const mapX = (x) => (mirror ? 1 - x : x) * w;

    ctx.save();
    ctx.strokeStyle = 'rgba(156, 232, 255, 0.9)';
    ctx.lineWidth = Math.max(1.8, w / 170);
    for (const [a, b] of HAND_CONNECTIONS) {
      const p1 = landmarks[a];
      const p2 = landmarks[b];
      ctx.beginPath();
      ctx.moveTo(mapX(p1.x), p1.y * h);
      ctx.lineTo(mapX(p2.x), p2.y * h);
      ctx.stroke();
    }

    const tipR = Math.max(3.2, w / 110);
    const jointR = Math.max(2.0, w / 160);
    for (let i = 0; i < landmarks.length; i++) {
      const p = landmarks[i];
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.fillStyle = isTip ? '#ffe082' : '#ffffff';
      ctx.beginPath();
      ctx.arc(mapX(p.x), p.y * h, isTip ? tipR : jointR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _onResults(results, nowOverride = null) {
    const now = typeof nowOverride === 'number' ? nowOverride : performance.now();
    const dtMs = this.lastResultAt > 0 ? Math.min(180, Math.max(16, now - this.lastResultAt)) : 45;
    this.lastResultAt = now;

    const raw2D = results.multiHandLandmarks?.[0] || null;
    const raw3D = results.multiHandWorldLandmarks?.[0] || null;

    if (!raw2D) {
      this.callbacks.onPan?.(0, 0, false);
      if (now - this.lastHandSeenAt > 480) {
        this._drawSkeleton(null);
        this._resetTrackingState();
        this._setBadge('请举手至镜头前');
      }
      return;
    }

    this.lastHandSeenAt = now;

    // Snappy EMA (0.68): glues skeleton & landmarks tightly to your fingers with zero rubber-band lag!
    const alpha = 0.68;
    this.smoothed2D = this._smoothArray(this.smoothed2D, raw2D, alpha);
    if (raw3D) {
      this.smoothed3D = this._smoothArray(this.smoothed3D, raw3D, alpha);
    }
    const lm2D = this.smoothed2D;
    const lm3D = raw3D ? this.smoothed3D : null;
    this._drawSkeleton(lm2D);

    const palmX = lm2D[9].x;
    const palmY = lm2D[9].y;
    let motionSpeed = 0;
    if (this.prevPalm2D) {
      motionSpeed = Math.hypot(palmX - this.prevPalm2D.x, palmY - this.prevPalm2D.y);
    }
    this.prevPalm2D = { x: palmX, y: palmY };

    const rawGesture = this._classifyGesture(lm2D, lm3D);
    this.lastRawGesture = rawGesture;

    // Snappy 1:1 open-palm orbit pan whenever hand is open in scatter mode
    if (this.committedMode === 'open' && rawGesture === 'open') {
      const mirror = this.facingMode === 'user';
      const targetX = (mirror ? 1 - palmX : palmX) * 2 - 1;
      const targetY = palmY * 2 - 1;
      this.smoothPanX += (targetX - this.smoothPanX) * 0.34;
      this.smoothPanY += (targetY - this.smoothPanY) * 0.34;
      const deadX = Math.abs(this.smoothPanX) < 0.09 ? 0 : (this.smoothPanX - Math.sign(this.smoothPanX) * 0.09) * 0.95;
      const deadY = Math.abs(this.smoothPanY) < 0.09 ? 0 : (this.smoothPanY - Math.sign(this.smoothPanY) * 0.09) * 0.95;
      this.callbacks.onPan?.(deadX, deadY, true);
    } else {
      this.callbacks.onPan?.(0, 0, false);
    }

    // Pause charging ONLY during extreme violent motion blur (>0.18/frame)
    if (motionSpeed > 0.18) return;

    // Real-time millisecond hold gate (FPS-independent: instant ~140ms on both 30fps tablet & 12fps phone!)
    if (rawGesture === 'none') {
      this.holdMs = Math.max(0, this.holdMs - dtMs * 0.7);
      if (this.holdMs <= 10) {
        this.holdGesture = 'none';
        this.holdFired = false;
        this._setBadge(this.committedMode !== 'none' ? GESTURE_LABELS[this.committedMode] : '已检测手部');
      }
      return;
    }

    if (rawGesture === this.holdGesture) {
      this.holdMs += dtMs;
    } else {
      this.holdGesture = rawGesture;
      this.holdMs = dtMs * 0.5;
      this.holdFired = false;
    }

    const requiredMs = HOLD_REQUIRED_MS[rawGesture] || 150;
    if (this.holdMs < requiredMs) {
      if (rawGesture !== this.committedMode) {
        this._setBadge(`识别${GESTURE_SHORT[rawGesture]}…`);
      } else {
        this._setBadge(GESTURE_LABELS[rawGesture]);
      }
      return;
    }

    // Trigger cleanly with crisp, natural cooldowns (420ms mode switch, 950ms firework, 1800ms photo)
    if (rawGesture === 'ok') {
      if (!this.holdFired && now - this.lastPhotoTriggerTime > 1800) {
        this.holdFired = true;
        this.lastPhotoTriggerTime = now;
        this._setBadge(GESTURE_LABELS.ok);
        this.callbacks.onGesture?.('ok');
      }
    } else if (rawGesture === 'point') {
      if (!this.holdFired && now - this.lastFireworkTriggerTime > 950) {
        this.holdFired = true;
        this.lastFireworkTriggerTime = now;
        this._setBadge(GESTURE_LABELS.point);
        this.callbacks.onGesture?.('point');
      }
    } else if (rawGesture !== this.committedMode && now - this.lastModeSwitchTime > 420) {
      this.holdFired = true;
      this.lastModeSwitchTime = now;
      this.committedMode = rawGesture;
      this._setBadge(GESTURE_LABELS[rawGesture]);
      this.callbacks.onGesture?.(rawGesture);
    } else if (rawGesture === this.committedMode) {
      this._setBadge(GESTURE_LABELS[rawGesture]);
    }
  }
}
