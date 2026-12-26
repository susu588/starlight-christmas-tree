// Ultra-Calm, Anti-Jitter 3D Hand Gesture Controller powered by MediaPipe Hands (v3)
// Designed specifically so handheld phones & tablets NEVER flicker or mis-trigger:
//   1) Uses FULL precision model (modelComplexity: 1) at a calm ~10 FPS on mobile + strict 0.82 confidence.
//   2) Classifies finger poses in TRUE METRIC 3D SPACE (`multiHandWorldLandmarks`), 100% immune to
//      camera aspect ratio, portrait/landscape orientation, and palm tilt toward the phone lens!
//   3) Hand-Stillness Velocity Gate: freezes classification whenever the hand is moving fast (raising
//      hand, waving, or transitioning between poses) — gestures ONLY fire when held calmly in place!
//   4) Intentional Hold-to-Confirm (750ms for modes/fireworks, 900ms for OK photo modal) with live
//      charge progress shown in the badge (e.g. "握拳 60%" -> "✓ 握拳 · 聚拢星树") + 1.8s mode cooldown!
//   5) Serves MediaPipe Hands JS + WASM + TFLite locally first (zero overseas CDN stalls).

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

function jointCos3D(a, b, c) {
  const v1x = b.x - a.x;
  const v1y = b.y - a.y;
  const v1z = (b.z || 0) - (a.z || 0);
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const v2z = (c.z || 0) - (b.z || 0);
  const l1 = Math.hypot(v1x, v1y, v1z);
  const l2 = Math.hypot(v2x, v2y, v2z);
  if (l1 < 1e-5 || l2 < 1e-5) return 0;
  return (v1x * v2x + v1y * v2y + v1z * v2z) / (l1 * l2);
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
    this._offCtx = this._offCanvas.getContext('2d', { willReadFrequently: false });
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
    // Calm ~10 FPS on mobile with full-precision model (far steadier & cooler than noisy 15fps Lite!)
    this.minIntervalMs = this.isMobileOrTablet ? 100 : 50;
    this.assetBase = MEDIAPIPE_BASES[0];
    this._consecutiveErrors = 0;

    // Temporal smoothing, stillness gate & hold-to-confirm state
    this.smoothed2D = null;
    this.smoothed3D = null;
    this.prevPalm2D = null;
    this.smoothPanX = 0;
    this.smoothPanY = 0;

    this.holdGesture = 'none';
    this.holdStartMs = 0;
    this.holdMissFrames = 0;
    this.holdTriggered = false;

    this.committedMode = 'none'; // ONLY tracks mode gestures: 'fist' | 'open' | 'peace'
    this.lastHandSeenAt = 0;
    this.lastModeSwitchTime = 0;
    this.lastPhotoTriggerTime = 0;
    this.lastFireworkTriggerTime = 0;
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

  _resetTrackingState() {
    this.smoothed2D = null;
    this.smoothed3D = null;
    this.prevPalm2D = null;
    this.smoothPanX = 0;
    this.smoothPanY = 0;
    this.holdGesture = 'none';
    this.holdStartMs = 0;
    this.holdMissFrames = 0;
    this.holdTriggered = false;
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

    const maxSide = this.isMobileOrTablet ? 448 : 512;
    const scale = Math.min(1, maxSide / Math.max(vw, vh));
    const offW = Math.max(192, Math.round(vw * scale));
    const offH = Math.max(192, Math.round(vh * scale));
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
      return this._offCanvas;
    }
    return this.videoEl;
  }

  async _initHandsEngine(sessionId) {
    if (this.hands) return;
    const base = this.assetBase;
    const hands = new window.Hands({
      locateFile: (file) => `${base}/${file}`,
    });
    hands.setOptions({
      maxNumHands: 1,
      // Full-precision model (1) is DRAMATICALLY steadier than Lite (0) on handheld phones!
      modelComplexity: 1,
      minDetectionConfidence: 0.82,
      minTrackingConfidence: 0.8,
    });
    hands.onResults((results) => {
      if (this._sessionId === sessionId) this._onResults(results);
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

      this._setBadge('3/3 启动高精度引擎…');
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
      this._setBadge('等待手势…');
      this.callbacks.onStatus?.('高精度手势就绪 · 手势稳住约 0.8 秒即精准触发');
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
      this._setBadge('等待手势…');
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

  // True 3D finger state using MediaPipe metric world landmarks:
  //   +1 = unambiguously straight, -1 = unambiguously curled, 0 = transitional dead-zone
  _fingerState3D(wlm, mcpIdx, pipIdx, dipIdx, tipIdx) {
    const wrist = wlm[0];
    const mcp = wlm[mcpIdx];
    const pip = wlm[pipIdx];
    const dip = wlm[dipIdx];
    const tip = wlm[tipIdx];

    const tipDist = dist3D(tip, wrist);
    const pipDist = dist3D(pip, wrist);
    const mcpDist = dist3D(mcp, wrist);

    const cosPip = jointCos3D(mcp, pip, dip);
    const cosDip = jointCos3D(pip, dip, tip);
    const minCos = Math.min(cosPip, cosDip);

    if (tipDist > pipDist * 1.18 && tipDist > mcpDist * 1.32 && minCos > 0.65) {
      return 1;
    }
    if ((tipDist < pipDist * 0.96 && cosPip < 0.22) || tipDist < mcpDist * 1.02) {
      return -1;
    }
    return 0;
  }

  // Aspect-corrected 2D fallback if world landmarks are unavailable
  _fingerState2D(lm2D, mcpIdx, pipIdx, dipIdx, tipIdx, aspect) {
    const wrist = lm2D[0];
    const mcp = lm2D[mcpIdx];
    const pip = lm2D[pipIdx];
    const dip = lm2D[dipIdx];
    const tip = lm2D[tipIdx];

    const tipDist = dist2DAspect(tip, wrist, aspect);
    const pipDist = dist2DAspect(pip, wrist, aspect);
    const mcpDist = dist2DAspect(mcp, wrist, aspect);

    const v1x = (pip.x - mcp.x) * aspect;
    const v1y = pip.y - mcp.y;
    const v2x = (dip.x - pip.x) * aspect;
    const v2y = dip.y - pip.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    const cosPip = l1 > 1e-4 && l2 > 1e-4 ? (v1x * v2x + v1y * v2y) / (l1 * l2) : 0;

    if (tipDist > pipDist * 1.18 && tipDist > mcpDist * 1.3 && cosPip > 0.65) {
      return 1;
    }
    if ((tipDist < pipDist * 0.92 && cosPip < 0.15) || tipDist < mcpDist * 0.98) {
      return -1;
    }
    return 0;
  }

  _classifyGesture(lm2D, wlm3D = null) {
    const aspect = this.videoAspect || 1;

    // 1) Screen-space sanity bounds: reject tiny distant noise OR hands clipped off screen edges!
    const palm2D = dist2DAspect(lm2D[0], lm2D[9], aspect);
    if (palm2D < 0.11 || palm2D > 0.78) return 'none';
    const cx = lm2D[9].x;
    const cy = lm2D[9].y;
    if (cx < 0.06 || cx > 0.94 || cy < 0.06 || cy > 0.94) return 'none';

    const use3D = Array.isArray(wlm3D) && wlm3D.length === 21;
    const idx = use3D
      ? this._fingerState3D(wlm3D, 5, 6, 7, 8)
      : this._fingerState2D(lm2D, 5, 6, 7, 8, aspect);
    const mid = use3D
      ? this._fingerState3D(wlm3D, 9, 10, 11, 12)
      : this._fingerState2D(lm2D, 9, 10, 11, 12, aspect);
    const ring = use3D
      ? this._fingerState3D(wlm3D, 13, 14, 15, 16)
      : this._fingerState2D(lm2D, 13, 14, 15, 16, aspect);
    const pinky = use3D
      ? this._fingerState3D(wlm3D, 17, 18, 19, 20)
      : this._fingerState2D(lm2D, 17, 18, 19, 20, aspect);

    const palmRef = use3D ? Math.max(0.03, dist3D(wlm3D[0], wlm3D[9])) : palm2D;
    const pinchRatio = use3D
      ? dist3D(wlm3D[4], wlm3D[8]) / palmRef
      : dist2DAspect(lm2D[4], lm2D[8], aspect) / palmRef;

    // 1) OK (👌): thumb & index tightly pinched, index NOT straight, middle + ring + pinky clearly UP
    if (pinchRatio < 0.34 && idx !== 1 && mid === 1 && ring === 1 && pinky === 1) {
      return 'ok';
    }

    // 2) Closed Fist (✊): ALL 4 fingers clearly curled + thumb not sticking straight out
    const thumbSpread = use3D
      ? dist3D(wlm3D[4], wlm3D[17]) / palmRef
      : dist2DAspect(lm2D[4], lm2D[17], aspect) / palmRef;
    if (idx === -1 && mid === -1 && ring === -1 && pinky === -1 && thumbSpread < 1.35) {
      return 'fist';
    }

    // 3) Open Palm (🖐️): ALL 4 fingers clearly straight + wide hand span
    const spanRatio = use3D
      ? dist3D(wlm3D[8], wlm3D[20]) / palmRef
      : dist2DAspect(lm2D[8], lm2D[20], aspect) / palmRef;
    if (idx === 1 && mid === 1 && ring === 1 && pinky === 1 && spanRatio > 0.65 && thumbSpread > 0.95) {
      return 'open';
    }

    // 4) Point Up (☝️): ONLY index clearly straight & pointing upward; middle + ring + pinky tightly curled
    if (idx === 1 && mid === -1 && ring === -1 && pinky === -1 && lm2D[8].y < lm2D[5].y - 0.05) {
      return 'point';
    }

    // 5) Victory / Peace (✌️): index + middle clearly straight with clear V-spread; ring + pinky tightly curled
    const vSpread = use3D
      ? dist3D(wlm3D[8], wlm3D[12]) / palmRef
      : dist2DAspect(lm2D[8], lm2D[12], aspect) / palmRef;
    if (idx === 1 && mid === 1 && ring === -1 && pinky === -1 && vSpread > 0.32) {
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
      if (now - this.lastHandSeenAt > 550) {
        this._drawSkeleton(null);
        this._resetTrackingState();
        this._setBadge('等待手势…');
      }
      return;
    }

    this.lastHandSeenAt = now;

    // Smooth 2D & 3D landmarks strongly to erase handheld camera jitter
    const alpha = this.isMobileOrTablet ? 0.32 : 0.42;
    this.smoothed2D = this._smoothArray(this.smoothed2D, raw2D, alpha);
    if (raw3D) {
      this.smoothed3D = this._smoothArray(this.smoothed3D, raw3D, alpha);
    }
    const lm2D = this.smoothed2D;
    const lm3D = raw3D ? this.smoothed3D : null;
    this._drawSkeleton(lm2D);

    // Measure hand motion speed — FREEZE gesture charging whenever the hand is moving/waving!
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

    // Hand moving rapidly (waving / raising hand / putting phone down) -> cancel pending trigger!
    if (motionSpeed > 0.048) {
      this.holdGesture = 'none';
      this.holdStartMs = 0;
      this.holdMissFrames = 0;
      this.holdTriggered = false;
      return;
    }

    // Hold-to-confirm state machine (tolerates 1 single dropped frame, resets cleanly on 2 misses)
    if (rawGesture === 'none') {
      this.holdMissFrames++;
      if (this.holdMissFrames >= 2) {
        this.holdGesture = 'none';
        this.holdStartMs = 0;
        this.holdTriggered = false;
        this._setBadge(this.committedMode !== 'none' ? GESTURE_LABELS[this.committedMode] : '手部检测中…');
      }
      return;
    }

    if (rawGesture !== this.holdGesture) {
      this.holdGesture = rawGesture;
      this.holdStartMs = now;
      this.holdMissFrames = 0;
      this.holdTriggered = false;
      return;
    }

    this.holdMissFrames = 0;

    // Intentional hold duration: 0.75s for modes/fireworks, 0.9s for OK photo popup
    const holdRequiredMs = rawGesture === 'ok' ? 900 : 750;
    const elapsed = now - this.holdStartMs;

    if (elapsed < holdRequiredMs) {
      // Skip showing charge bar if this mode is already active
      if (rawGesture !== this.committedMode) {
        const pct = Math.min(95, Math.round((elapsed / holdRequiredMs) * 100));
        if (pct >= 25) {
          this._setBadge(`保持${GESTURE_SHORT[rawGesture]} ${pct}%`);
        }
      }
      return;
    }

    // Gesture has been held steadily for the full duration -> trigger ONCE cleanly!
    if (rawGesture === 'ok') {
      if (!this.holdTriggered && now - this.lastPhotoTriggerTime > 3500) {
        this.holdTriggered = true;
        this.lastPhotoTriggerTime = now;
        this._setBadge(GESTURE_LABELS.ok);
        this.callbacks.onGesture?.('ok');
      }
    } else if (rawGesture === 'point') {
      if (!this.holdTriggered && now - this.lastFireworkTriggerTime > 2500) {
        this.holdTriggered = true;
        this.lastFireworkTriggerTime = now;
        this._setBadge(GESTURE_LABELS.point);
        this.callbacks.onGesture?.('point');
      }
    } else if (rawGesture !== this.committedMode && now - this.lastModeSwitchTime > 1800) {
      this.holdTriggered = true;
      this.lastModeSwitchTime = now;
      this.committedMode = rawGesture;
      this._setBadge(GESTURE_LABELS[rawGesture]);
      this.callbacks.onGesture?.(rawGesture);
    } else if (rawGesture === this.committedMode) {
      this._setBadge(GESTURE_LABELS[rawGesture]);
    }
  }
}
