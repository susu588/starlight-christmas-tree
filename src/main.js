import { DEFAULT_SETTINGS, THEMES } from './config/presets.js';
import { generateDefaultMemories } from './assets/defaultMemories.js';
import { ChristmasScene } from './scene/ChristmasScene.js?v=g6';
import { UIController } from './ui/UIController.js?v=g6';
import { HandGestureController } from './gestures/HandGestureController.js?v=g6';
import { MusicBox } from './audio/MusicBox.js';

const COPY_STORAGE_KEY = 'starlight_tree_custom_copy_v5';
const COPY_KEYS = [
  'dateBadge',
  'merryText',
  'fireworkText',
  'blessingEyebrow',
  'blessingLead',
  'blessingHero1',
  'blessingHero2',
  'blessingBody',
  'photoStyle',
];

function loadSavedCopy() {
  try {
    const raw = localStorage.getItem(COPY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const out = {};
    for (const k of COPY_KEYS) {
      if (typeof parsed[k] === 'string' && parsed[k].length > 0) out[k] = parsed[k];
    }
    return out;
  } catch {
    return {};
  }
}

function loadUrlOverrides() {
  try {
    const params = new URLSearchParams(window.location.search);
    const map = {
      date: 'dateBadge',
      merry: 'merryText',
      fw: 'fireworkText',
      eyebrow: 'blessingEyebrow',
      lead: 'blessingLead',
      h1: 'blessingHero1',
      h2: 'blessingHero2',
      msg: 'blessingBody',
      style: 'photoStyle',
    };
    const out = {};
    let hasCustomParam = false;
    for (const [param, key] of Object.entries(map)) {
      const v = params.get(param);
      if (v && v.trim()) {
        out[key] = v.trim();
        hasCustomParam = true;
      }
    }
    const theme = params.get('theme');
    if (theme && THEMES[theme]) out.theme = theme;

    // Treat ANY shared link (?shared=1) OR link carrying custom blessing params as a clean recipient view
    const isSharedView = params.get('shared') === '1' || hasCustomParam;
    return { overrides: out, isSharedView };
  } catch {
    return { overrides: {}, isSharedView: false };
  }
}

function saveCopy(state) {
  try {
    const payload = {};
    for (const k of COPY_KEYS) payload[k] = state[k];
    localStorage.setItem(COPY_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

const PUBLIC_PAGES_BASE = 'https://susu588.github.io/starlight-christmas-tree/';

function buildShareUrl(state, overrideBaseUrl = null) {
  const url = overrideBaseUrl ? new URL(overrideBaseUrl) : new URL(window.location.href);
  url.search = '';
  url.searchParams.set('shared', '1');

  const pairs = [
    ['date', 'dateBadge'],
    ['merry', 'merryText'],
    ['fw', 'fireworkText'],
    ['eyebrow', 'blessingEyebrow'],
    ['lead', 'blessingLead'],
    ['h1', 'blessingHero1'],
    ['h2', 'blessingHero2'],
    ['msg', 'blessingBody'],
    ['style', 'photoStyle'],
    ['theme', 'theme'],
  ];
  for (const [param, key] of pairs) {
    if (state[key] && state[key] !== DEFAULT_SETTINGS[key]) {
      url.searchParams.set(param, state[key]);
    }
  }
  return url.toString();
}

async function fetchLocalServerInfo() {
  const host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') return null;
  try {
    const res = await fetch('/api/server-info', { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;opacity:0;';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}

function bootstrap() {
  const savedCopy = loadSavedCopy();
  const { overrides: urlOverrides, isSharedView } = loadUrlOverrides();
  document.body.classList.toggle('is-shared-view', isSharedView);

  const state = {
    ...DEFAULT_SETTINGS,
    ...savedCopy,
    ...urlOverrides,
  };

  // Ensure bloomIntensity matches the active theme default on load
  const initialTheme = THEMES[state.theme] || THEMES.nebulaViolet;
  state.bloomIntensity = initialTheme.bloomStrength;

  const defaultMemories = generateDefaultMemories();
  let customPhotos = [];
  let customObjectUrls = [];
  let serverInfo = null;

  fetchLocalServerInfo().then((info) => {
    serverInfo = info;
  });

  const canvas = document.getElementById('treeCanvas');
  const musicBox = new MusicBox();
  let ui;

  function getShareOptions() {
    const host = window.location.hostname;
    const isLocalhost = host === 'localhost' || host === '127.0.0.1';
    const publicUrl = isLocalhost ? buildShareUrl(state, PUBLIC_PAGES_BASE) : buildShareUrl(state);

    let lanUrl = '';
    let isLanHttps = false;
    if (isLocalhost) {
      if (serverInfo?.lanHttpsUrls?.length > 0 && serverInfo.httpsActive) {
        lanUrl = buildShareUrl(state, serverInfo.lanHttpsUrls[0]);
        isLanHttps = true;
      } else if (serverInfo?.lanHttpUrls?.length > 0) {
        lanUrl = buildShareUrl(state, serverInfo.lanHttpUrls[0]);
      }
    }
    return { publicUrl, lanUrl, isLanHttps, showLanSwitch: isLocalhost && Boolean(lanUrl) };
  }

  const scene = new ChristmasScene(canvas, state, {
    onPhotoSelect(photoIndex) {
      ui?.openPhotoModal(photoIndex);
    },
    onFireworkBurst(type, userTriggered) {
      musicBox.playFireworkSound(type, userTriggered);
    },
    onUserSkyClick() {
      // If a drawer is open on mobile/desktop, tapping the canvas cleanly closes the drawer instead of firing a hidden firework!
      if (document.body.classList.contains('is-panel-open')) {
        ui?.setPanelOpen(false);
        ui?.setPhotoDrawerOpen(false);
        return false;
      }
      musicBox.unlockSfx();
      return true;
    },
    onIntroStart() {
      ui?.setIntroMode(true);
    },
    onIntroCodeLines(count) {
      ui?.renderCodeLines(count);
    },
    onMerryReveal(progress) {
      ui?.setMerryReveal(progress);
    },
    onIntroComplete(skipped) {
      ui?.setIntroMode(false);
      ui?.setMerryReveal(1);
      // Shared recipient links NEVER pop up editing reminders!
      if (!skipped && !isSharedView) {
        ui?.showToast('点击夜空随时绽放巨幕烟花 ✨', 3000);
      }
    },
  });

  const gestureCtrl = new HandGestureController(
    document.getElementById('webcamVideo'),
    document.getElementById('webcamCanvas'),
    {
      onStatus(msg) {
        if (msg) ui.showToast(msg, 3600);
      },
      onGestureBadge(label) {
        ui.setGestureBadge(label);
      },
      onVideoReady(info) {
        ui.updateWebcamLayout(info);
      },
      onPan(nx, ny, active) {
        scene.setGesturePan(nx, ny, active);
      },
      onGesture(gesture) {
        if (gesture === 'fist') {
          if (ui.el.dialog.open) ui.closePhotoModal();
          setMode('tree');
        } else if (gesture === 'open') {
          if (ui.el.dialog.open) ui.closePhotoModal();
          setMode('scatter');
        } else if (gesture === 'peace') {
          if (ui.el.dialog.open) ui.closePhotoModal();
          setMode('heart');
        } else if (gesture === 'ok') {
          if (!ui.el.dialog.open) {
            scene.selectClosestPhoto(true);
          }
        } else if (gesture === 'point') {
          musicBox.unlockSfx();
          scene.launchFireworkSalvo('celebrate', true);
        }
      },
    }
  );

  function setMode(modeId) {
    state.mode = modeId;
    scene.setMode(modeId, false);
    gestureCtrl.syncSceneMode(modeId);
    ui.syncFromState();
  }

  function applyPhotos() {
    const hasCustom = customPhotos.length > 0;
    const list = hasCustom ? customPhotos : defaultMemories;
    scene.setPhotos(list);
    ui.renderPhotoGallery(list, hasCustom);
  }

  ui = new UIController(
    state,
    {
      onModeChange(modeId) {
        setMode(modeId);
      },
      onThemeChange(themeId) {
        state.theme = themeId;
        scene.applyTheme(themeId, true);
        ui.syncFromState();
      },
      onCustomCopyChange() {
        saveCopy(state);
      },
      onCameraPreset(presetId) {
        scene.applyCameraPreset(presetId);
      },
      onLaunchFirework() {
        musicBox.unlockSfx();
        scene.launchFireworkSalvo('celebrate', true);
      },
      onLaunchTextFirework() {
        musicBox.unlockSfx();
        scene.launchFireworkSalvo('text', true);
        ui.showToast(`「${state.fireworkText || '圣诞快乐'}」文字烟花正在升空 ✨`);
      },
      onReplayIntro() {
        scene.startIntro();
      },
      onSkipIntro() {
        scene.skipIntro();
      },
      async onOpenShareModal() {
        if (!serverInfo) serverInfo = await fetchLocalServerInfo();
        ui.openShareModal(getShareOptions());
      },
      async onCopyShareLink(explicitUrl) {
        const target = explicitUrl || getShareOptions().publicUrl;
        try {
          await copyTextToClipboard(target);
          ui.showToast('专属公网祝福链接已复制（发给异地好友点开即看，无编辑提醒） ✨', 3600);
        } catch {
          ui.showToast('复制失败，请长按链接框手动复制', 3000);
        }
      },
      async onNativeShare(url) {
        if (navigator.share) {
          try {
            await navigator.share({
              title: `${state.blessingHero1 || '顺遂平安'} · 星光圣诞树`,
              text: `${state.blessingLead || '祝愿你'}${state.blessingHero1 || ''}${state.blessingHero2 || ''} ✨`,
              url,
            });
            return;
          } catch (err) {
            if (err?.name === 'AbortError') return;
          }
        }
        try {
          await copyTextToClipboard(url);
          ui.showToast('当前浏览器不支持系统分享面板，已为你复制专属链接 ✨', 3400);
        } catch {
          ui.showToast('请手动复制上方专属链接分享', 3000);
        }
      },
      onSettingChange(key, value) {
        if (key === 'showFireworks' && !value) {
          scene.clearAutoFireworks();
        }
      },
      onResetDefaults() {
        saveCopy(state);
        scene.applyTheme(state.theme, true);
        scene.setMode(state.mode, false);
        scene.applyCameraPreset(state.cameraPreset);
        ui.syncFromState();
      },
      onThumbClick(photoIndex) {
        scene.selectPhotoWithTether(photoIndex, false);
      },
      onModalClose() {
        scene.clearFocusedPhoto();
      },
      onUploadPhotos(files) {
        const validFiles = files.filter((f) => f.type.startsWith('image/'));
        if (validFiles.length === 0) {
          ui.showToast('请选择图片格式文件（JPG / PNG / WebP）');
          return;
        }
        const added = validFiles.map((file) => {
          const url = URL.createObjectURL(file);
          customObjectUrls.push(url);
          const cleanName = file.name.replace(/\.[^.]+$/, '');
          return {
            id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: cleanName.slice(0, 24) || '我的圣诞回忆',
            date: 'PERSONAL MEMORY',
            url,
            isDefault: false,
          };
        });
        customPhotos = [...customPhotos, ...added].slice(0, 36);
        applyPhotos();
        ui.showToast(`已放入 ${added.length} 张照片，点击树上相片即可欣赏 ✨`);
      },
      onResetPhotos() {
        customObjectUrls.forEach((u) => URL.revokeObjectURL(u));
        customObjectUrls = [];
        customPhotos = [];
        applyPhotos();
        ui.showToast('已恢复内置星光记忆画作');
      },
      async onToggleGesture() {
        if (gestureCtrl.active || gestureCtrl._starting) {
          gestureCtrl.stop();
          scene.setGesturePerfMode(false);
          ui.setGestureActive(false);
          ui.showToast('已关闭手势控制');
        } else {
          try {
            scene.setGesturePerfMode(true);
            ui.setGestureActive(true);
            ui.setGestureBadge('1/3 开启相机…');
            await gestureCtrl.start();
            gestureCtrl.syncSceneMode(state.mode);
          } catch (err) {
            gestureCtrl.stop();
            scene.setGesturePerfMode(false);
            ui.setGestureActive(false);
            ui.showToast(err?.message || '无法启动摄像头手势识别，可直接使用鼠标/触屏交互', 5600);
          }
        }
      },
      onSwitchCamera() {
        gestureCtrl.switchCamera();
      },
      onToggleMusic() {
        const playing = musicBox.toggle();
        ui.setMusicActive(playing);
        ui.showToast(playing ? '圣诞八音盒已响起 ♪' : '已静音');
      },
    },
    { isSharedView }
  );

  window.__STARLIGHT_TREE__ = {
    state,
    scene,
    ui,
    isSharedView,
    setMode,
    setTheme: (id) => {
      state.theme = id;
      scene.applyTheme(id, true);
      ui.syncFromState();
    },
    replayIntro: () => scene.startIntro(),
    skipIntro: () => scene.skipIntro(),
    launchFirework: (preset = 'celebrate') => scene.launchFireworkSalvo(preset, false),
    openPhoto: (idx = 0) => ui.openPhotoModal(idx),
    closePhoto: () => ui.closePhotoModal(),
    openShare: () => ui.callbacks.onOpenShareModal?.(),
    closeShare: () => ui.closeShareModal(),
    togglePanel: (open) => ui.setPanelOpen(open),
    togglePhotoDrawer: (open) => ui.setPhotoDrawerOpen(open),
  };

  applyPhotos();
  scene.startIntro();

  function animate() {
    requestAnimationFrame(animate);
    scene.update();
  }
  animate();
}

bootstrap();
