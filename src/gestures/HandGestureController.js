// Mobile-, Tablet- & Desktop-ready 21-landmark hand gesture tracker powered by MediaPipe Hands
// Root-cause fixes for mobile initialization hangs:
//   1) Serves MediaPipe Hands JS + WASM + TFLite LOCALLY first (./vendor/mediapipe-hands),
//      eliminating 30s+ overseas CDN hangs on phones, with CDN fallback if unavailable.
//   2) Requests getUserMedia IMMEDIATELY inside the user's tap gesture (never drops iOS Safari activation).
//   3) Feeds a compact aspect-preserving offscreen 2D canvas to MediaPipe on mobile/tablet
//      (fixes iOS Safari <video> texture stalls & boosts FPS).
//   4) Explicit step-by-step badge progress + 15s initialization timeout + clear error recovery
//      (NEVER silently wedges on "初始化中…").

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

// Local same-origin assets FIRST (instant over LAN/static hosting!), CDN mirrors as fallback
const MEDIAPIPE_BASES = [
  './vendor/mediapipe-hands',
  'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240',
  'https://fastly.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240',
  'https://unpkg.com/@mediapipe/hands@0.4.1675469240',
];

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

    // Compact offscreen capture canvas for rock-solid iOS Safari / Android Chrome inference
    this._offCanvas = document.createElement('canvas');
    this._offCtx = this._offCanvas.getContext('2d', { willReadFrequently: false });

    this.active = false;
    this._starting = false;
    this._sessionId = 0;
    this.stream = null;
    this.hands = null;
    this.rafId = null;
    this.processing = false;
    this.lastSendAt = 0;
    this.minIntervalMs = this.isMobileOrTablet ? 70 : 35;
    this.stableThreshold = this.isMobileOrTablet ? 3 : 4;
    this.assetBase = MEDIAPIPE_BASES[0];
    this._consecutiveErrors = 0;

    this.lastRawGesture = 'none';
    this.stableCount = 0;
    this.committedGesture = 'none';
    this.lastPhotoTriggerTime = 0;
    this.lastFireworkTriggerTime = 0;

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
        setTimeout(() => this._syncVideoDimensions(), 300);
      }
    };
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
        // Try next source
      }
    }
    if (!loaded) {
      throw new Error('手势识别脚本加载失败，请确认网络连接后重试');
    }
  }

  async _openCameraStream() {
    const idealW = this.isMobileOrTablet ? 360 : 640;
    const idealH = this.isMobileOrTablet ? 480 : 480;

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

  _syncVideoDimensions() {
    const vw = this.videoEl.videoWidth || 360;
    const vh = this.videoEl.videoHeight || 480;
    this.canvasEl.width = vw;
    this.canvasEl.height = vh;
    this.videoAspect = vw / Math.max(1, vh);

    // Compact offscreen buffer (<= 320px max side on mobile) for fast & stable WASM uploads
    const maxSide = this.isMobileOrTablet ? 320 : 480;
    const scale = Math.min(1, maxSide / Math.max(vw, vh));
    this._offCanvas.width = Math.max(160, Math.round(vw * scale));
    this._offCanvas.height = Math.max(120, Math.round(vh * scale));

    this.callbacks.onVideoReady?.({
      width: vw,
      height: vh,
      aspect: this.videoAspect,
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
      modelComplexity: this.isMobileOrTablet ? 0 : 1,
      minDetectionConfidence: this.isMobileOrTablet ? 0.56 : 0.65,
      minTrackingConfidence: 0.55,
    });
    hands.onResults((results) => {
      if (this._sessionId === sessionId) this._onResults(results);
    });

    // Explicitly initialize WASM + TFLite with a hard timeout so it NEVER hangs forever on "初始化中…"
    if (typeof hands.initialize === 'function') {
      await withTimeout(
        hands.initialize(),
        16000,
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

    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          '手机/平板启用摄像头手势需要 HTTPS 安全连接：请用电脑端「分享扫码」打开 https://...:5443/（首次点继续访问）'
        );
      }

      // iOS Safari / iPadOS inline playback attributes MUST be set before srcObject
      this.videoEl.setAttribute('playsinline', '');
      this.videoEl.setAttribute('webkit-playsinline', '');
      this.videoEl.muted = true;
      this.videoEl.autoplay = true;

      // STEP 1: Request camera IMMEDIATELY inside tap gesture so mobile Safari never drops permission!
      this.callbacks.onGestureBadge?.('1/3 开启相机…');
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
      this._syncVideoDimensions();
      if (this._sessionId !== sessionId) return;

      // STEP 2: Load local MediaPipe Hands JS (instant over LAN/same-origin!)
      this.callbacks.onGestureBadge?.('2/3 加载模型…');
      await this._ensureMediaPipe();
      if (this._sessionId !== sessionId) return;

      // STEP 3: Warm up WASM + TFLite engine with strict timeout
      this.callbacks.onGestureBadge?.('3/3 启动识别…');
      await this._initHandsEngine(sessionId);
      if (this._sessionId !== sessionId || !this.hands) return;

      // Run 1 verified warmup inference frame so we know the engine is genuinely live!
      const warmupFrame = this._captureInputFrame();
      await withTimeout(
        this.hands.send({ image: warmupFrame }),
        14000,
        '手势识别引擎预热超时，请关闭后台重开或切换系统浏览器'
      );
      if (this._sessionId !== sessionId) return;

      document.addEventListener('visibilitychange', this._onVisibility);
      window.addEventListener('orientationchange', this._onOrientation);

      this.active = true;
      this._consecutiveErrors = 0;
      this.lastSendAt = performance.now();
      this.callbacks.onGestureBadge?.('等待手势…');
      this.callbacks.onStatus?.('手势已就绪 · 握拳聚拢 / 张手散开 / OK看图 / ☝️放烟花');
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
    this._stopStream();
    try {
      this.callbacks.onGestureBadge?.('切换镜头…');
      this.stream = await this._openCameraStream();
      this.videoEl.srcObject = this.stream;
      await this.videoEl.play();
      this._syncVideoDimensions();
      this.callbacks.onGestureBadge?.('等待手势…');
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
          if (
            this.canvasEl.width !== this.videoEl.videoWidth ||
            this.canvasEl.height !== this.videoEl.videoHeight
          ) {
            this._syncVideoDimensions();
          }
          const frame = this._captureInputFrame();
          await withTimeout(this.hands.send({ image: frame }), 6000, 'frame-timeout');
          this._consecutiveErrors = 0;
        } catch {
          this._consecutiveErrors++;
          if (this._consecutiveErrors >= 6) {
            this.callbacks.onGestureBadge?.('识别波动，请重试');
          }
        } finally {
          this.processing = false;
        }
      }
      this._loop(sessionId);
    });
  }

  _classifyGesture(lm) {
    const aspect = this.videoAspect || 1;
    const wrist = lm[0];
    const palmScale = Math.max(0.07, dist2DAspect(wrist, lm[9], aspect));

    const isExtended = (tipIdx, pipIdx) =>
      dist2DAspect(lm[tipIdx], wrist, aspect) > dist2DAspect(lm[pipIdx], wrist, aspect) * 1.15;

    const indexUp = isExtended(8, 6);
    const middleUp = isExtended(12, 10);
    const ringUp = isExtended(16, 14);
    const pinkyUp = isExtended(20, 18);
    const extendedCount = [indexUp, middleUp, ringUp, pinkyUp].filter(Boolean).length;

    const pinchDist = dist2DAspect(lm[4], lm[8], aspect) / palmScale;
    if (pinchDist < 0.38 && middleUp && ringUp) return 'ok';
    if (extendedCount === 0) return 'fist';
    if (indexUp && !middleUp && !ringUp && !pinkyUp) return 'point';
    if (indexUp && middleUp && !ringUp && !pinkyUp) return 'peace';
    if (extendedCount >= 4) return 'open';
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
    const lm = results.multiHandLandmarks?.[0] || null;
    this._drawSkeleton(lm);

    if (!lm) {
      this.stableCount = 0;
      this.lastRawGesture = 'none';
      this.callbacks.onPan?.(0, 0, false);
      this.callbacks.onGestureBadge?.('等待手势…');
      return;
    }

    const gesture = this._classifyGesture(lm);
    const mirror = this.facingMode === 'user';

    const palmX = (mirror ? 1 - lm[9].x : lm[9].x) * 2 - 1;
    const palmY = lm[9].y * 2 - 1;
    if (gesture === 'open') {
      this.callbacks.onPan?.(palmX, palmY, true);
    } else {
      this.callbacks.onPan?.(0, 0, false);
    }

    if (gesture === this.lastRawGesture) {
      this.stableCount++;
    } else {
      this.lastRawGesture = gesture;
      this.stableCount = 1;
    }

    if (this.stableCount >= this.stableThreshold && gesture !== 'none') {
      const labels = {
        fist: '握拳 · 聚拢星树',
        open: '张手 · 漫天星河',
        ok: 'OK · 拾取照片',
        peace: '比耶 · 星光爱心',
        point: '指天 · 绽放烟花',
      };
      this.callbacks.onGestureBadge?.(labels[gesture] || '');

      const now = performance.now();
      if (gesture === 'ok') {
        if (now - this.lastPhotoTriggerTime > 2200) {
          this.lastPhotoTriggerTime = now;
          this.committedGesture = gesture;
          this.callbacks.onGesture?.('ok');
        }
      } else if (gesture === 'point') {
        if (now - this.lastFireworkTriggerTime > 1600) {
          this.lastFireworkTriggerTime = now;
          this.committedGesture = gesture;
          this.callbacks.onGesture?.('point');
        }
      } else if (gesture !== this.committedGesture) {
        this.committedGesture = gesture;
        this.callbacks.onGesture?.(gesture);
      }
    }
  }
}
