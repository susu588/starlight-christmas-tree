// Mobile-, Tablet- & Desktop-ready 21-landmark hand gesture tracker powered by MediaPipe Hands
// Anti-jitter architecture for rock-solid phone & tablet tracking:
//   1) Serves MediaPipe Hands JS + WASM + TFLite LOCALLY first (./vendor/mediapipe-hands),
//      eliminating 30s+ overseas CDN hangs, with CDN fallback if unavailable.
//   2) High confidence gate (0.72+) + handedness score & minimum palm-scale rejection (filters background noise).
//   3) Exponential Moving Average (EMA) smoothing on all 21 landmarks + smooth deadzone pan control.
//   4) Tilt-invariant 3-state finger classifier (UP / CURLED / AMBIGUOUS) combining wrist distance ratios
//      AND MCP->PIP->TIP joint bend angles so half-bent transitional poses NEVER misfire random gestures!
//   5) Sliding majority-vote window (6/8 frames) + hold-duration gate + 950ms global mode-switch cooldown
//      + 450ms hand-loss grace window so modes and badges NEVER jump erratically!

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

const GESTURE_LABELS = {
  fist: '握拳 · 聚拢星树',
  open: '张手 · 漫天星河',
  ok: 'OK · 拾取照片',
  peace: '比耶 · 星光爱心',
  point: '指天 · 绽放烟花',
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

function dist2DAspect(a, b, aspect = 1) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

// Cosine of bend angle at joint B between segments A->B and B->C in aspect-corrected 2D space.
// Returns ~+1.0 when finger is straight, <= 0.15 when finger is strongly folded (>81 deg bend).
function jointStraightnessCos(a, b, c, aspect = 1) {
  const v1x = (b.x - a.x) * aspect;
  const v1y = b.y - a.y;
  const v2x = (c.x - b.x) * aspect;
  const v2y = c.y - b.y;
  const len1 = Math.hypot(v1x, v1y);
  const len2 = Math.hypot(v2x, v2y);
  if (len1 < 1e-4 || len2 < 1e-4) return 0;
  return (v1x * v2x + v1y * v2y) / (len1 * len2);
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

    this.active = false;
    this._starting = false;
    this._sessionId = 0;
    this.stream = null;
    this.hands = null;
    this.rafId = null;
    this.processing = false;
    this.lastSendAt = 0;
    this.minIntervalMs = this.isMobileOrTablet ? 66 : 36; // ~15fps mobile, ~28fps desktop
    this.assetBase = MEDIAPIPE_BASES[0];
    this._consecutiveErrors = 0;

    // Anti-jitter temporal smoothing & consensus voting state
    this.smoothedLm = null;
    this.smoothPanX = 0;
    this.smoothPanY = 0;
    this.history = [];
    this.historySize = this.isMobileOrTablet ? 7 : 8;
    this.consensusRequired = this.isMobileOrTablet ? 5 : 6;
    this.candidateGesture = 'none';
    this.candidateSince = 0;
    this.committedGesture = 'none';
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
        setTimeout(() => this._syncVideoDimensions(), 300);
      }
    };
  }

  _setBadge(text) {
    if (text === this._lastBadgeText) return;
    this._lastBadgeText = text;
    this.callbacks.onGestureBadge?.(text);
  }

  _resetTrackingState() {
    this.smoothedLm = null;
    this.history.length = 0;
    this.candidateGesture = 'none';
    this.candidateSince = 0;
    this.smoothPanX = 0;
    this.smoothPanY = 0;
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

  _syncVideoDimensions() {
    const vw = this.videoEl.videoWidth || 360;
    const vh = this.videoEl.videoHeight || 480;
    this.canvasEl.width = vw;
    this.canvasEl.height = vh;

    // 420px offscreen canvas gives crisp finger landmarks while keeping mobile WASM fast & smooth
    const maxSide = this.isMobileOrTablet ? 420 : 512;
    const scale = Math.min(1, maxSide / Math.max(vw, vh));
    const offW = Math.max(180, Math.round(vw * scale));
    const offH = Math.max(180, Math.round(vh * scale));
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
      modelComplexity: this.isMobileOrTablet ? 0 : 1,
      // Strict confidence thresholds eliminate false background detections & twitchy tracking on phones
      minDetectionConfidence: this.isMobileOrTablet ? 0.72 : 0.75,
      minTrackingConfidence: this.isMobileOrTablet ? 0.72 : 0.72,
    });
    hands.onResults((results) => {
      if (this._sessionId === sessionId) this._onResults(results);
    });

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
    this._resetTrackingState();
    this.committedGesture = 'none';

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
      this._syncVideoDimensions();
      if (this._sessionId !== sessionId) return;

      this._setBadge('2/3 加载模型…');
      await this._ensureMediaPipe();
      if (this._sessionId !== sessionId) return;

      this._setBadge('3/3 启动识别…');
      await this._initHandsEngine(sessionId);
      if (this._sessionId !== sessionId || !this.hands) return;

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
      this._setBadge('等待手势…');
      this.callbacks.onStatus?.('手势已就绪 · 保持手势约半秒即可稳定切换');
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
      this._syncVideoDimensions();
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
    this.committedGesture = 'none';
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
            this._setBadge('识别波动，请重试');
          }
        } finally {
          this.processing = false;
        }
      }
      this._loop(sessionId);
    });
  }

  _smoothLandmarks(rawLm) {
    // Low-pass EMA filter kills frame-to-frame phone landmark tremor without feeling laggy
    const alpha = this.isMobileOrTablet ? 0.38 : 0.48;
    if (!this.smoothedLm || this.smoothedLm.length !== rawLm.length) {
      this.smoothedLm = rawLm.map((p) => ({ x: p.x, y: p.y, z: p.z || 0 }));
      return this.smoothedLm;
    }
    // If hand jumped across the frame (new hand entered), snap smoothly instead of dragging
    const jump = Math.hypot(rawLm[0].x - this.smoothedLm[0].x, rawLm[0].y - this.smoothedLm[0].y);
    const k = jump > 0.25 ? 0.85 : alpha;
    for (let i = 0; i < rawLm.length; i++) {
      this.smoothedLm[i].x += (rawLm[i].x - this.smoothedLm[i].x) * k;
      this.smoothedLm[i].y += (rawLm[i].y - this.smoothedLm[i].y) * k;
      this.smoothedLm[i].z += ((rawLm[i].z || 0) - this.smoothedLm[i].z) * k;
    }
    return this.smoothedLm;
  }

  // Returns +1 (clearly UP/straight), -1 (clearly CURLED/folded), or 0 (AMBIGUOUS mid-transition)
  _fingerState(lm, mcpIdx, pipIdx, dipIdx, tipIdx, aspect) {
    const wrist = lm[0];
    const mcp = lm[mcpIdx];
    const pip = lm[pipIdx];
    const dip = lm[dipIdx];
    const tip = lm[tipIdx];

    const tipDist = dist2DAspect(tip, wrist, aspect);
    const pipDist = dist2DAspect(pip, wrist, aspect);
    const mcpDist = dist2DAspect(mcp, wrist, aspect);

    const cosPip = jointStraightnessCos(mcp, pip, dip, aspect);
    const cosDip = jointStraightnessCos(pip, dip, tip, aspect);
    const minCos = Math.min(cosPip, cosDip);

    // Clearly straight & extended
    if (tipDist > pipDist * 1.16 && tipDist > mcpDist * 1.26 && minCos > 0.56) {
      return 1;
    }
    // Clearly folded / curled tightly into palm (strict threshold prevents mid-motion misfires!)
    if ((tipDist < pipDist * 0.92 && cosPip < 0.15) || tipDist < mcpDist * 0.98) {
      return -1;
    }
    // Ambiguous intermediate state (during hand open/close transition)
    return 0;
  }

  _classifyGesture(lm) {
    const aspect = this.videoAspect || 1;
    const wrist = lm[0];
    const palmScale = dist2DAspect(wrist, lm[9], aspect);

    // Reject tiny distant hands / noisy background false positives
    if (palmScale < 0.085) return 'none';

    const idx = this._fingerState(lm, 5, 6, 7, 8, aspect);
    const mid = this._fingerState(lm, 9, 10, 11, 12, aspect);
    const ring = this._fingerState(lm, 13, 14, 15, 16, aspect);
    const pinky = this._fingerState(lm, 17, 18, 19, 20, aspect);

    // 1) OK / Pinch (👌): thumb tip & index tip tightly touching, index bent, middle+ring+pinky clearly UP
    const pinchRatio = dist2DAspect(lm[4], lm[8], aspect) / palmScale;
    if (pinchRatio < 0.3 && idx !== 1 && mid === 1 && ring === 1 && pinky === 1) {
      return 'ok';
    }

    // 2) Closed Fist (✊): ALL 4 fingers unambiguously CURLED (never fires on half-relaxed hands!)
    if (idx === -1 && mid === -1 && ring === -1 && pinky === -1) {
      return 'fist';
    }

    // 3) Open Palm (🖐️): ALL 4 fingers unambiguously UP + palm open
    const spreadRatio = dist2DAspect(lm[8], lm[20], aspect) / palmScale;
    if (idx === 1 && mid === 1 && ring === 1 && pinky === 1 && spreadRatio > 0.62) {
      return 'open';
    }

    // 4) Point Up (☝️): ONLY index clearly UP (pointing upward) and other 3 clearly CURLED
    if (idx === 1 && mid === -1 && ring === -1 && pinky === -1 && lm[8].y < lm[5].y) {
      return 'point';
    }

    // 5) Victory / Peace (✌️): index + middle clearly UP with V-spread, ring + pinky clearly CURLED
    const vSpread = dist2DAspect(lm[8], lm[12], aspect) / palmScale;
    if (idx === 1 && mid === 1 && ring === -1 && pinky === -1 && vSpread > 0.24) {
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

  _getConsensusGesture() {
    if (this.history.length < this.consensusRequired) return 'none';
    const counts = {};
    let bestGesture = 'none';
    let bestCount = 0;
    for (const g of this.history) {
      if (g === 'none') continue;
      counts[g] = (counts[g] || 0) + 1;
      if (counts[g] > bestCount) {
        bestCount = counts[g];
        bestGesture = g;
      }
    }
    return bestCount >= this.consensusRequired ? bestGesture : 'none';
  }

  _onResults(results) {
    const now = performance.now();
    const rawLm = results.multiHandLandmarks?.[0] || null;
    const score = results.multiHandedness?.[0]?.score ?? 1.0;

    // Reject low-confidence ghost hands
    if (!rawLm || score < 0.72) {
      this.callbacks.onPan?.(0, 0, false);
      if (now - this.lastHandSeenAt > 450) {
        this._drawSkeleton(null);
        this._resetTrackingState();
        this._setBadge('等待手势…');
      }
      return;
    }

    this.lastHandSeenAt = now;
    const lm = this._smoothLandmarks(rawLm);
    this._drawSkeleton(lm);

    const rawGesture = this._classifyGesture(lm);
    this.history.push(rawGesture);
    if (this.history.length > this.historySize) {
      this.history.shift();
    }

    const consensus = this._getConsensusGesture();

    // Smooth parallax pan ONLY when Open Palm is genuinely active & committed (never on 1-frame noise!)
    if (this.committedGesture === 'open' && (consensus === 'open' || rawGesture === 'open')) {
      const mirror = this.facingMode === 'user';
      const targetX = (mirror ? 1 - lm[9].x : lm[9].x) * 2 - 1;
      const targetY = lm[9].y * 2 - 1;
      this.smoothPanX += (targetX - this.smoothPanX) * 0.22;
      this.smoothPanY += (targetY - this.smoothPanY) * 0.22;
      // Deadzone around center so slight hand tremor keeps the tree steady
      const deadX = Math.abs(this.smoothPanX) < 0.14 ? 0 : this.smoothPanX;
      const deadY = Math.abs(this.smoothPanY) < 0.14 ? 0 : this.smoothPanY;
      this.callbacks.onPan?.(deadX, deadY, true);
    } else {
      this.callbacks.onPan?.(0, 0, false);
    }

    if (consensus === 'none') {
      this.candidateGesture = 'none';
      this.candidateSince = 0;
      return;
    }

    if (consensus !== this.candidateGesture) {
      this.candidateGesture = consensus;
      this.candidateSince = now;
      return;
    }

    // Require brief intentional hold duration so transitioning fingers never trigger stray modes!
    const holdRequiredMs = consensus === 'ok' ? 420 : 340;
    if (now - this.candidateSince < holdRequiredMs) {
      return;
    }

    this._setBadge(GESTURE_LABELS[consensus] || '');

    if (consensus === 'ok') {
      if (now - this.lastPhotoTriggerTime > 2800) {
        this.lastPhotoTriggerTime = now;
        this.lastModeSwitchTime = now;
        this.committedGesture = 'ok';
        this.callbacks.onGesture?.('ok');
      }
    } else if (consensus === 'point') {
      if (now - this.lastFireworkTriggerTime > 2000) {
        this.lastFireworkTriggerTime = now;
        this.committedGesture = 'point';
        this.callbacks.onGesture?.('point');
      }
    } else if (consensus !== this.committedGesture && now - this.lastModeSwitchTime > 950) {
      this.lastModeSwitchTime = now;
      this.committedGesture = consensus;
      this.callbacks.onGesture?.(consensus);
    }
  }
}
