// Balanced, Rock-Solid 3D Hand Gesture Controller powered by MediaPipe Hands (v5)
// Calibrated for real handheld phones, tablets & desktops (including dim indoor rooms):
//   1) Mobile uses fast Lite model (modelComplexity: 0, 0.42 detect/track) + auto dim-room
//      contrast/exposure lift on the offscreen inference canvas so hands lock instantly even
//      in cozy/low-light rooms without changing the user's video preview.
//   2) Uses anatomical KNUCKLE RATIO (`dist(tip, mcp) / dist(pip, mcp)`) in TRUE 3D WORLD SPACE
//      (`multiHandWorldLandmarks`) with tolerant thresholds so fingers-held-together Open Palm
//      and short pinkies both classify accurately.
//   3) Smooth Leaky-Bucket Hold Accumulator (~0.52s steady hold) + Gentle Velocity Gate +
//      1.5s mode cooldown: responsive when you intentionally pose, zero random jumping!
//   4) Always re-binds `hands.onResults` for the current session so stop() -> start() never drops frames.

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

function detectMobileOrTablet() {
  const ua = navigator.userAgent || '';
  const uaMobile = /Android|iPhone|iPad|iPod|HarmonyOS|Mobile|Tablet/i.test(ua);
  const ipadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const touchSmall = navigator.maxTouchPoints > 0 && Math.min(window.innerWidth, window.innerHeight) <= 1024;
  return uaMobile || ipadOS || touchSmall;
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

    this.isMobileOrTablet = detectMobileOrTablet();
    this.facingMode = 'user';
    this.videoAspect = 4 / 3;

    this._offCanvas = document.createElement('canvas');
    this._offCtx = this._offCanvas.getContext('2d', { willReadFrequently: true });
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
    this.minIntervalMs = this.isMobileOrTablet ? 80 : 45; // ~12fps mobile, ~22fps desktop
    this.assetBase = MEDIAPIPE_BASES[0];
    this._consecutiveErrors = 0;

    // Smoothing + leaky-bucket hold accumulator state
    this.smoothed2D = null;
    this.smoothed3D = null;
    this.prevPalm2D = null;
    this.smoothPanX = 0;
    this.smoothPanY = 0;

    this.chargeGesture = 'none';
    this.chargeValue = 0; // 0..1 smooth accumulator (survives single-frame noise!)
    this.chargeFired = false;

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
        setTimeout(() => this._syncVideoDimensions(true), 350);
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
    this.chargeGesture = 'none';
    this.chargeValue = 0;
    this.chargeFired = false;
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
    const idealW = this.isMobileOrTablet ? 480 : 640;
    const idealH = this.isMobileOrTablet ? 640 : 480;

    const attempts = [
      {
        video: {
          facingMode: { ideal: this.facingMode },
          width: { ideal: idealW },
          height: { ideal: idealH },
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
    const vw = this.videoEl.videoWidth || 360;
    const vh = this.videoEl.videoHeight || 480;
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

    const maxSide = this.isMobileOrTablet ? 360 : 512;
    const scale = Math.min(1, maxSide / Math.max(vw, vh));
    const offW = Math.max(160, Math.round(vw * scale));
    const offH = Math.max(160, Math.round(vh * scale));
    this._offCanvas.width = offW;
    this._offCanvas.height = offH;
    this.videoAspect = this.isMobileOrTablet ? offW / Math.max(1, offH) : vw / Math.max(1, vh);

    this.callbacks.onVideoReady?.({
      width: vw,
      height: vh,
      aspect: vw / Math.max(1, vh),
      facingMode: this.facingMode,
    });
  }

  _captureInputFrame() {
    if (!this.isMobileOrTablet) return this.videoEl;
    const w = this._offCanvas.width;
    const h = this._offCanvas.height;
    if (w > 0 && h > 0 && this.videoEl.readyState >= 2) {
      this._offCtx.drawImage(this.videoEl, 0, 0, w, h);

      // Auto low-light contrast + exposure lift for dark/cozy rooms (boosts hand contrast for MediaPipe ONLY!)
      try {
        const img = this._offCtx.getImageData(0, 0, w, h);
        const d = img.data;
        let sum = 0;
        let samples = 0;
        const stride = Math.max(16, Math.floor(d.length / 4 / 120) * 4);
        for (let i = 0; i < d.length; i += stride) {
          sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
          samples++;
        }
        const avgLuma = sum / Math.max(1, samples);
        if (avgLuma > 4 && avgLuma < 120) {
          const gain = Math.min(2.25, 138 / Math.max(26, avgLuma));
          const blackFloor = 10;
          const lift = 12;
          for (let i = 0; i < d.length; i += 4) {
            d[i] = Math.min(255, Math.max(0, (d[i] - blackFloor) * gain + lift));
            d[i + 1] = Math.min(255, Math.max(0, (d[i + 1] - blackFloor) * gain + lift));
            d[i + 2] = Math.min(255, Math.max(0, (d[i + 2] - blackFloor) * gain + lift));
          }
          this._offCtx.putImageData(img, 0, 0);
        }
      } catch {
        // Ignore security/readback issues if any
      }

      return this._offCanvas;
    }
    return this.videoEl;
  }

  async _initHandsEngine(sessionId) {
    if (this.hands) {
      // CRITICAL: always re-bind onResults to the current sessionId when reusing the engine!
      this.hands.onResults((results) => {
        if (this._sessionId === sessionId && this.active) this._onResults(results);
      });
      return;
    }
    const base = this.assetBase;
    const hands = new window.Hands({
      locateFile: (file) => `${base}/${file}`,
    });
    hands.setOptions({
      maxNumHands: 1,
      // Mobile uses Lite (0) + 0.42 confidence for instant lock in dim rooms; anti-jitter layer handles stability!
      modelComplexity: this.isMobileOrTablet ? 0 : 1,
      minDetectionConfidence: this.isMobileOrTablet ? 0.42 : 0.60,
      minTrackingConfidence: this.isMobileOrTablet ? 0.42 : 0.55,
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

      const warmupFrame = this._captureInputFrame();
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
          const frame = this._captureInputFrame();
          await withTimeout(this.hands.send({ image: frame }), 6000, 'frame-timeout');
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

  // Anatomically invariant KNUCKLE RATIO works identically across ALL 4 fingers (even short pinky!):
  //   Straight finger: dist(TIP, MCP) / dist(PIP, MCP) ≈ 1.85 – 2.25
  //   Curled finger:   dist(TIP, MCP) / dist(PIP, MCP) ≈ 0.55 – 1.25
  //   Returns +1 (straight), -1 (curled), or 0 (transitional deadband)
  _fingerState(lm, mcpIdx, pipIdx, dipIdx, tipIdx, is3D, aspect) {
    const d = is3D ? dist3D : (a, b) => dist2DAspect(a, b, aspect);
    const wrist = lm[0];
    const mcp = lm[mcpIdx];
    const pip = lm[pipIdx];
    const dip = lm[dipIdx];
    const tip = lm[tipIdx];

    const mcpToPip = Math.max(1e-4, d(mcp, pip));
    const knuckleRatio = d(mcp, tip) / mcpToPip;
    const wristRatio = d(wrist, tip) / Math.max(1e-4, d(wrist, pip));

    // Gentle PIP straightness cosine (real straight finger ≈ 0.85..1.0; relaxed half-bent < 0.35)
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

    // Clearly straight & extended (accepts naturally cupped palms up to ~60° bend, rejects half-curled rest)
    if (knuckleRatio > 1.55 && wristRatio > 1.07 && cosPip > 0.48) {
      return 1;
    }
    // Clearly curled / folded into palm
    if (knuckleRatio < 1.32 || wristRatio < 0.98) {
      return -1;
    }
    return 0;
  }

  _classifyGesture(lm2D, wlm3D = null) {
    const aspect = this.videoAspect || 1;
    const palm2D = dist2DAspect(lm2D[0], lm2D[9], aspect);
    if (palm2D < 0.06 || palm2D > 1.15) return 'none';

    const use3D = Array.isArray(wlm3D) && wlm3D.length === 21;
    const src = use3D ? wlm3D : lm2D;
    const d = use3D ? dist3D : (a, b) => dist2DAspect(a, b, aspect);

    const idx = this._fingerState(src, 5, 6, 7, 8, use3D, aspect);
    const mid = this._fingerState(src, 9, 10, 11, 12, use3D, aspect);
    const ring = this._fingerState(src, 13, 14, 15, 16, use3D, aspect);
    const pinky = this._fingerState(src, 17, 18, 19, 20, use3D, aspect);
    const upCount = [idx, mid, ring, pinky].filter((v) => v === 1).length;
    const curledCount = [idx, mid, ring, pinky].filter((v) => v === -1).length;

    const palmRef = Math.max(0.03, d(src[0], src[9]));
    const pinchRatio = d(src[4], src[8]) / palmRef;

    // 1) OK (👌): thumb tip & index tip tightly pinched while middle + ring clearly extended
    if (pinchRatio < 0.36 && mid === 1 && ring === 1 && pinky !== -1) {
      return 'ok';
    }

    // 2) Closed Fist (✊): all 4 fingers curled (or 3 curled + 0 extended to tolerate pinky occlusion)
    if (curledCount === 4 || (curledCount >= 3 && upCount === 0)) {
      return 'fist';
    }

    // 3) Open Palm (🖐️): 4 fingers straight (or 3 straight + 0 curled), works even when fingers are held together!
    if (upCount === 4 || (upCount >= 3 && curledCount === 0)) {
      return 'open';
    }

    // 4) Point Up (☝️): ONLY index clearly straight & pointing upward; other 3 curled
    if (idx === 1 && mid === -1 && ring === -1 && pinky === -1 && lm2D[8].y < lm2D[5].y - 0.03) {
      return 'point';
    }

    // 5) Victory / Peace (✌️): index + middle straight with V-spread; ring + pinky curled
    const vSpread = d(src[8], src[12]) / palmRef;
    if (idx === 1 && mid === 1 && ring === -1 && pinky === -1 && vSpread > 0.22) {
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
    ctx.strokeStyle = 'rgba(156, 232, 255, 0.88)';
    ctx.lineWidth = Math.max(1.8, w / 180);
    for (const [a, b] of HAND_CONNECTIONS) {
      const p1 = landmarks[a];
      const p2 = landmarks[b];
      ctx.beginPath();
      ctx.moveTo(mapX(p1.x), p1.y * h);
      ctx.lineTo(mapX(p2.x), p2.y * h);
      ctx.stroke();
    }

    const tipR = Math.max(3.0, w / 115);
    const jointR = Math.max(2.0, w / 165);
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

  _onResults(results) {
    const now = performance.now();
    const raw2D = results.multiHandLandmarks?.[0] || null;
    const raw3D = results.multiHandWorldLandmarks?.[0] || null;

    if (!raw2D) {
      this.callbacks.onPan?.(0, 0, false);
      if (now - this.lastHandSeenAt > 600) {
        this._drawSkeleton(null);
        this._resetTrackingState();
        this._setBadge('请举手至镜头前');
      }
      return;
    }

    this.lastHandSeenAt = now;

    const alpha = this.isMobileOrTablet ? 0.45 : 0.50;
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

    // Gentle open-palm parallax ONLY when already in committed 'open' mode
    if (this.committedMode === 'open' && rawGesture === 'open') {
      const mirror = this.facingMode === 'user';
      const targetX = (mirror ? 1 - palmX : palmX) * 2 - 1;
      const targetY = palmY * 2 - 1;
      this.smoothPanX += (targetX - this.smoothPanX) * 0.14;
      this.smoothPanY += (targetY - this.smoothPanY) * 0.14;
      const deadX = Math.abs(this.smoothPanX) < 0.24 ? 0 : (this.smoothPanX - Math.sign(this.smoothPanX) * 0.24) * 0.65;
      const deadY = Math.abs(this.smoothPanY) < 0.24 ? 0 : (this.smoothPanY - Math.sign(this.smoothPanY) * 0.24) * 0.65;
      this.callbacks.onPan?.(deadX, deadY, true);
    } else {
      this.callbacks.onPan?.(0, 0, false);
    }

    // Gentle velocity guard: pause charging ONLY while waving rapidly (> 0.085/frame)
    if (motionSpeed > 0.085) {
      this.chargeValue = Math.max(0, this.chargeValue - 0.2);
      return;
    }

    // Smooth leaky-bucket charge (survives 1-2 noisy frames without resetting to 0!)
    if (rawGesture === 'none') {
      this.chargeValue = Math.max(0, this.chargeValue - 0.14);
      if (this.chargeValue <= 0.02) {
        this.chargeGesture = 'none';
        this.chargeFired = false;
        this._setBadge(this.committedMode !== 'none' ? GESTURE_LABELS[this.committedMode] : '已检测手部');
      }
      return;
    }

    if (rawGesture === this.chargeGesture) {
      // ~5 steady frames (~0.45-0.55s on mobile, ~0.6s for OK) to reach 100% — snappy yet jitter-free!
      const step = rawGesture === 'ok' ? 0.17 : 0.22;
      this.chargeValue = Math.min(1.0, this.chargeValue + step);
    } else {
      this.chargeValue -= 0.34;
      if (this.chargeValue <= 0) {
        this.chargeGesture = rawGesture;
        this.chargeValue = 0.22;
        this.chargeFired = false;
      }
      return;
    }

    if (this.chargeValue < 1.0) {
      if (rawGesture !== this.committedMode && this.chargeValue >= 0.16) {
        this._setBadge(`保持${GESTURE_SHORT[rawGesture]} ${Math.round(this.chargeValue * 100)}%`);
      } else if (rawGesture === this.committedMode) {
        this._setBadge(GESTURE_LABELS[rawGesture]);
      }
      return;
    }

    // Charge reached 100% -> trigger cleanly with solid anti-bounce cooldowns!
    if (rawGesture === 'ok') {
      if (!this.chargeFired && now - this.lastPhotoTriggerTime > 3000) {
        this.chargeFired = true;
        this.lastPhotoTriggerTime = now;
        this._setBadge(GESTURE_LABELS.ok);
        this.callbacks.onGesture?.('ok');
      }
    } else if (rawGesture === 'point') {
      if (!this.chargeFired && now - this.lastFireworkTriggerTime > 2200) {
        this.chargeFired = true;
        this.lastFireworkTriggerTime = now;
        this._setBadge(GESTURE_LABELS.point);
        this.callbacks.onGesture?.('point');
      }
    } else if (rawGesture !== this.committedMode && now - this.lastModeSwitchTime > 1500) {
      this.chargeFired = true;
      this.lastModeSwitchTime = now;
      this.committedMode = rawGesture;
      this._setBadge(GESTURE_LABELS[rawGesture]);
      this.callbacks.onGesture?.(rawGesture);
    } else if (rawGesture === this.committedMode) {
      this._setBadge(GESTURE_LABELS[rawGesture]);
    }
  }
}
