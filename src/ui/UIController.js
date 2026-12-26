import { THEMES, MODES, DEFAULT_SETTINGS, AMBIENT_POETIC_CODE } from '../config/presets.js';
import { NOEL_CODE_LINES } from '../scene/IntroDirector.js';
import { qrcode } from 'qrcode-generator';

let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
}

export class UIController {
  constructor(state, callbacks, options = {}) {
    this.state = state;
    this.callbacks = callbacks;
    this.isSharedView = Boolean(options.isSharedView);
    this.photos = [];
    this.modalIndex = 0;
    this._currentShareUrl = '';
    this._idleTimer = null;

    this._cacheElements();
    this._applySharedViewCleanups();
    this._bindDialogModernFallbacks(this.el.dialog, () => this.closePhotoModal());
    this._bindDialogModernFallbacks(this.el.shareDialog, () => this.closeShareModal());
    this._bindControls();
    this._bindCapsuleAutoFade();
    this._syncAllSliders();
    this.syncFromState();
  }

  _cacheElements() {
    this.el = {
      hud: document.getElementById('hudLayer'),
      dateBadgeDisplay: document.getElementById('dateBadgeDisplay'),
      merryBanner: document.getElementById('merryBanner'),
      codeOverlay: document.getElementById('codeOverlay'),
      codeHeader: document.getElementById('codeHeader'),
      codeLinesList: document.getElementById('codeLinesList'),

      blessingCard: document.getElementById('blessingCard'),
      blessingEyebrowDisplay: document.getElementById('blessingEyebrowDisplay'),
      blessingLeadDisplay: document.getElementById('blessingLeadDisplay'),
      blessingHero1Display: document.getElementById('blessingHero1Display'),
      blessingHero2Display: document.getElementById('blessingHero2Display'),
      blessingBodyDisplay: document.getElementById('blessingBodyDisplay'),

      bottomCapsuleWrap: document.getElementById('bottomCapsuleWrap'),
      modeEnTitle: document.getElementById('modeEnTitle'),
      modeZhSub: document.getElementById('modeZhSub'),
      modeButtons: Array.from(document.querySelectorAll('[data-mode]')),

      photoDrawer: document.getElementById('photoDrawer'),
      togglePhotoDrawerBtn: document.getElementById('togglePhotoDrawerBtn'),
      closePhotoDrawerBtn: document.getElementById('closePhotoDrawerBtn'),
      uploadBtn: document.getElementById('uploadPhotosBtn'),
      uploadInput: document.getElementById('photoFileInput'),
      photoStatus: document.getElementById('photoStatusText'),
      resetPhotosBtn: document.getElementById('resetPhotosBtn'),
      galleryGrid: document.getElementById('photoThumbGrid'),
      photoStyleBtns: Array.from(document.querySelectorAll('[data-photo-style]')),
      photoLimitBtns: Array.from(document.querySelectorAll('[data-photo-limit]')),

      settingsPanel: document.getElementById('settingsPanel'),
      togglePanelBtn: document.getElementById('togglePanelBtn'),
      closePanelBtn: document.getElementById('closePanelBtn'),
      themeButtons: Array.from(document.querySelectorAll('[data-theme]')),

      inputDateBadge: document.getElementById('inputDateBadge'),
      inputMerryText: document.getElementById('inputMerryText'),
      inputFireworkText: document.getElementById('inputFireworkText'),
      testTextFireworkBtn: document.getElementById('testTextFireworkBtn'),
      inputBlessingEyebrow: document.getElementById('inputBlessingEyebrow'),
      inputBlessingLead: document.getElementById('inputBlessingLead'),
      inputBlessingHero1: document.getElementById('inputBlessingHero1'),
      inputBlessingHero2: document.getElementById('inputBlessingHero2'),
      inputBlessingBody: document.getElementById('inputBlessingBody'),
      openShareBtn: document.getElementById('openShareBtn'),
      openShareFromPanelBtn: document.getElementById('openShareFromPanelBtn'),
      copyShareLinkBtn: document.getElementById('copyShareLinkBtn'),
      cameraPresetSelect: document.getElementById('cameraPresetSelect'),
      resetDefaultsBtn: document.getElementById('resetDefaultsBtn'),

      sliders: Array.from(document.querySelectorAll('input[type="range"][data-setting]')),
      toggles: Array.from(document.querySelectorAll('button[role="switch"][data-setting]')),

      launchFireworkBtn: document.getElementById('launchFireworkBtn'),
      replayIntroBtn: document.getElementById('replayIntroBtn'),
      skipIntroBtn: document.getElementById('skipIntroBtn'),
      panoramaBtn: document.getElementById('togglePanoramaBtn'),
      gestureBtn: document.getElementById('toggleGestureBtn'),
      musicBtn: document.getElementById('toggleMusicBtn'),
      zenBtn: document.getElementById('toggleZenBtn'),
      restoreHudBtn: document.getElementById('restoreHudBtn'),

      webcamCard: document.getElementById('webcamPipCard'),
      webcamVideo: document.getElementById('webcamVideo'),
      switchCameraBtn: document.getElementById('switchCameraBtn'),
      webcamBadge: document.getElementById('gestureBadge'),
      toast: document.getElementById('toastBanner'),

      dialog: document.getElementById('photoModal'),
      modalImg: document.getElementById('modalPhotoImg'),
      modalCaption: document.getElementById('modalPhotoCaption'),
      modalDate: document.getElementById('modalPhotoDate'),
      modalCounter: document.getElementById('modalCounter'),
      modalPrevBtn: document.getElementById('modalPrevBtn'),
      modalNextBtn: document.getElementById('modalNextBtn'),
      modalCloseBtn: document.getElementById('modalCloseBtn'),

      shareDialog: document.getElementById('shareModal'),
      shareCloseBtn: document.getElementById('shareCloseBtn'),
      shareTargetTabs: document.getElementById('shareTargetTabs'),
      shareTargetBtns: Array.from(document.querySelectorAll('[data-share-target]')),
      shareQrBox: document.getElementById('shareQrBox'),
      shareHintText: document.getElementById('shareHintText'),
      shareUrlInput: document.getElementById('shareUrlInput'),
      nativeShareBtn: document.getElementById('nativeShareBtn'),
      modalCopyLinkBtn: document.getElementById('modalCopyLinkBtn'),
    };
  }

  _applySharedViewCleanups() {
    if (!this.isSharedView) return;
    // In shared recipient links, never show edit prompts or hover tooltips on blessing/calligraphy
    this.el.blessingCard.removeAttribute('title');
    this.el.merryBanner.removeAttribute('title');
  }

  _bindDialogModernFallbacks(dialog, closeFn) {
    if (!dialog) return;

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e)) closeFn();
      });
    }

    dialog.addEventListener('cancel', (event) => {
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        closeFn();
      }
    });
  }

  _bindCapsuleAutoFade() {
    const wake = () => {
      this.el.bottomCapsuleWrap.classList.remove('is-idle');
      clearTimeout(this._idleTimer);
      this._idleTimer = window.setTimeout(() => {
        const anyOpen =
          this.el.settingsPanel.classList.contains('is-open') ||
          this.el.photoDrawer.classList.contains('is-open');
        if (!anyOpen && !document.body.classList.contains('is-intro')) {
          this.el.bottomCapsuleWrap.classList.add('is-idle');
        }
      }, 6500);
    };

    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('pointermove', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });
    wake();
  }

  _bindControls() {
    // Photo dialog buttons & keyboard nav
    this.el.dialog.addEventListener('close', () => {
      this.el.dialog.returnValue = '';
      this.callbacks.onModalClose?.();
    });
    this.el.modalCloseBtn.addEventListener('click', () => this.closePhotoModal());
    this.el.modalPrevBtn.addEventListener('click', () => this.stepPhoto(-1));
    this.el.modalNextBtn.addEventListener('click', () => this.stepPhoto(1));

    // Share dialog buttons
    this.el.shareDialog.addEventListener('close', () => {
      this.el.shareDialog.returnValue = '';
    });
    this.el.shareCloseBtn.addEventListener('click', () => this.closeShareModal());
    this.el.openShareBtn.addEventListener('click', () => {
      this.setPanelOpen(false);
      this.setPhotoDrawerOpen(false);
      this.callbacks.onOpenShareModal?.();
    });
    this.el.openShareFromPanelBtn.addEventListener('click', () => {
      this.setPanelOpen(false);
      this.callbacks.onOpenShareModal?.();
    });
    this.el.modalCopyLinkBtn.addEventListener('click', () => {
      this.callbacks.onCopyShareLink?.(this._currentShareUrl);
    });
    this.el.nativeShareBtn.addEventListener('click', () => {
      this.callbacks.onNativeShare?.(this._currentShareUrl);
    });
    this.el.shareUrlInput.addEventListener('click', () => this.el.shareUrlInput.select());
    this.el.shareTargetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._shareTargetMode = btn.dataset.shareTarget;
        this._renderShareTarget();
      });
    });

    window.addEventListener('keydown', (e) => {
      if (!this.el.dialog.open) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.stepPhoto(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.stepPhoto(1);
      }
    });

    // Photo upload, style & tree photo limit
    this.el.uploadBtn.addEventListener('click', () => this.el.uploadInput.click());
    this.el.uploadInput.addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length > 0) this.callbacks.onUploadPhotos?.(files);
      e.target.value = '';
    });
    this.el.resetPhotosBtn.addEventListener('click', () => this.callbacks.onResetPhotos?.());

    this.el.photoStyleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.photoStyle = btn.dataset.photoStyle;
        this._syncPhotoStyleButtons();
        this.callbacks.onCustomCopyChange?.();
        this.showToast(this.state.photoStyle === 'polaroid' ? '已切换为「拍立得相片」风格' : '已切换为「星光圆泡」风格');
      });
    });

    this.el.photoLimitBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.treePhotoLimit = Number(btn.dataset.photoLimit);
        this._syncPhotoLimitButtons();
        this.showToast(this.state.treePhotoLimit > 0 ? '聚拢树态仅点缀精选 5 张照片' : '聚拢树态展示全部照片');
      });
    });

    // Mode buttons
    this.el.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onModeChange?.(btn.dataset.mode));
    });

    // Theme chips
    this.el.themeButtons.forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onThemeChange?.(btn.dataset.theme));
    });

    // Editable blessing fields (live sync — always available inside settings panel!)
    const bindInput = (el, key, fallback = '') => {
      el.addEventListener('input', () => {
        this.state[key] = el.value || fallback;
        this._renderEditorialCopy();
        this.callbacks.onCustomCopyChange?.();
      });
    };
    bindInput(this.el.inputDateBadge, 'dateBadge', '12 — 25');
    bindInput(this.el.inputBlessingEyebrow, 'blessingEyebrow', '圣诞祝福');
    bindInput(this.el.inputBlessingLead, 'blessingLead', '祝愿你');
    bindInput(this.el.inputBlessingHero1, 'blessingHero1', '顺遂平安');
    bindInput(this.el.inputBlessingHero2, 'blessingHero2', '万事如意');
    bindInput(this.el.inputBlessingBody, 'blessingBody', '');

    this.el.inputMerryText.addEventListener('input', () => {
      const raw = this.el.inputMerryText.value || 'Merry / Christmas';
      this.state.merryText = raw.replace(/\s*\/\s*/g, '\n');
      this._renderMerryBanner();
      this.callbacks.onCustomCopyChange?.();
    });

    this.el.inputFireworkText.addEventListener('input', () => {
      this.state.fireworkText = this.el.inputFireworkText.value || '圣诞快乐';
      this.callbacks.onCustomCopyChange?.();
    });
    this.el.testTextFireworkBtn.addEventListener('click', () => this.callbacks.onLaunchTextFirework?.());
    this.el.copyShareLinkBtn.addEventListener('click', () => this.callbacks.onCopyShareLink?.());

    // Direct click-to-edit on Blessing/Calligraphy ONLY in creator mode (disabled in shared recipient view!)
    if (!this.isSharedView) {
      this.el.blessingCard.addEventListener('click', () => {
        this.setPanelOpen(true);
        setTimeout(() => this.el.inputBlessingHero1.focus(), 160);
      });
      this.el.merryBanner.addEventListener('click', () => {
        this.setPanelOpen(true);
        setTimeout(() => this.el.inputMerryText.focus(), 160);
      });
    }

    // Camera preset
    this.el.cameraPresetSelect.addEventListener('change', (e) => {
      this.state.cameraPreset = e.target.value;
      this.setPanoramaActive(e.target.value === 'panorama');
      this.callbacks.onCameraPreset?.(e.target.value);
    });

    // Range sliders
    this.el.sliders.forEach((slider) => {
      slider.addEventListener('input', () => {
        this._syncSlider(slider);
        const key = slider.dataset.setting;
        const val = parseFloat(slider.value);
        this.state[key] = val;
        this._updateSliderReadout(slider, val);
        this.callbacks.onSettingChange?.(key, val);
      });
    });

    // Visual toggle switch buttons (pure <button role="switch"> — 100% responsive on every mobile/tablet/desktop browser)
    this.el.toggles.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = btn.dataset.setting;
        const label = btn.dataset.label || btn.textContent?.trim() || key;
        const next = !Boolean(this.state[key]);
        this.state[key] = next;
        this._syncSwitchButton(btn, next);
        if (key === 'showBlessingCard' || key === 'showAmbientCode') {
          this._syncOverlayVisibility();
        }
        this.callbacks.onSettingChange?.(key, next);
        const extra = key === 'showBlessingCard' && !next ? '（收起面板可见）' : '';
        this.showToast(`${next ? '已开启' : '已关闭'}「${label}」${extra}`, 1800);
      });
    });

    // Prevent touch/pointer drags inside drawers from bubbling into 3D OrbitControls or backdrop
    for (const drawer of [this.el.settingsPanel, this.el.photoDrawer]) {
      drawer.addEventListener('pointerdown', (e) => e.stopPropagation());
      drawer.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    }

    // Drawers (mutually exclusive)
    this.el.togglePhotoDrawerBtn.addEventListener('click', () => this.setPhotoDrawerOpen());
    this.el.closePhotoDrawerBtn.addEventListener('click', () => this.setPhotoDrawerOpen(false));
    this.el.togglePanelBtn.addEventListener('click', () => this.setPanelOpen());
    this.el.closePanelBtn.addEventListener('click', () => this.setPanelOpen(false));

    // Reset defaults
    this.el.resetDefaultsBtn.addEventListener('click', () => {
      Object.assign(this.state, { ...DEFAULT_SETTINGS });
      this.setPanoramaActive(false);
      this.syncFromState();
      this.callbacks.onResetDefaults?.();
      this.showToast('已恢复默认星光与祝福配置');
    });

    // Action buttons
    this.el.launchFireworkBtn.addEventListener('click', () => this.callbacks.onLaunchFirework?.());
    this.el.replayIntroBtn.addEventListener('click', () => {
      this.setPanelOpen(false);
      this.setPhotoDrawerOpen(false);
      this.setPanoramaActive(false);
      this.callbacks.onReplayIntro?.();
    });
    this.el.skipIntroBtn.addEventListener('click', () => this.callbacks.onSkipIntro?.());
    this.el.panoramaBtn.addEventListener('click', () => {
      const next = !document.body.classList.contains('is-panorama');
      this.setPanoramaActive(next);
      this.state.cameraPreset = next ? 'panorama' : 'classic';
      this.el.cameraPresetSelect.value = this.state.cameraPreset;
      this.callbacks.onCameraPreset?.(this.state.cameraPreset);
    });
    this.el.gestureBtn.addEventListener('click', () => this.callbacks.onToggleGesture?.());
    this.el.switchCameraBtn.addEventListener('click', () => this.callbacks.onSwitchCamera?.());
    this.el.musicBtn.addEventListener('click', () => this.callbacks.onToggleMusic?.());

    // Zen mode
    this.el.zenBtn.addEventListener('click', () => {
      this.setPanelOpen(false);
      this.setPhotoDrawerOpen(false);
      document.body.classList.add('is-zen');
    });
    this.el.restoreHudBtn.addEventListener('click', () => {
      document.body.classList.remove('is-zen');
    });
  }

  _syncSlider(slider) {
    slider.style.setProperty('--attr-min', slider.min || '0');
    slider.style.setProperty('--attr-max', slider.max || '100');
    slider.style.setProperty('--control-value', slider.value);
  }

  _updateSliderReadout(slider, val) {
    const out = document.querySelector(`[data-readout="${slider.dataset.setting}"]`);
    if (!out) return;
    const fmt = slider.dataset.format;
    const text = fmt === 'pct' ? `${Math.round(val * 100)}%` : `${val.toFixed(2)}×`;
    out.textContent = text;
    slider.setAttribute('aria-valuetext', text);
  }

  _syncSwitchButton(btn, isOn) {
    btn.classList.toggle('is-on', isOn);
    btn.setAttribute('aria-checked', String(isOn));
  }

  _syncAllSliders() {
    this.el.sliders.forEach((s) => {
      const val = this.state[s.dataset.setting];
      if (val !== undefined) s.value = String(val);
      this._syncSlider(s);
      this._updateSliderReadout(s, parseFloat(s.value));
    });
  }

  _syncPhotoStyleButtons() {
    this.el.photoStyleBtns.forEach((btn) => {
      const active = btn.dataset.photoStyle === this.state.photoStyle;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  _syncPhotoLimitButtons() {
    this.el.photoLimitBtns.forEach((btn) => {
      const active = Number(btn.dataset.photoLimit) === Number(this.state.treePhotoLimit);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  _renderMerryBanner() {
    const text = this.state.merryText || 'Merry\nChristmas';
    this.el.merryBanner.textContent = '';
    const lines = text.split('\n');
    lines.forEach((line, idx) => {
      if (idx > 0) this.el.merryBanner.appendChild(document.createElement('br'));
      this.el.merryBanner.appendChild(document.createTextNode(line));
    });
  }

  _renderEditorialCopy() {
    this.el.dateBadgeDisplay.textContent = this.state.dateBadge || '12 — 25';
    this.el.blessingEyebrowDisplay.textContent = this.state.blessingEyebrow || '圣诞祝福';
    this.el.blessingLeadDisplay.textContent = this.state.blessingLead || '祝愿你';
    this.el.blessingHero1Display.textContent = this.state.blessingHero1 || '顺遂平安';
    this.el.blessingHero2Display.textContent = this.state.blessingHero2 || '万事如意';
    this.el.blessingBodyDisplay.textContent = this.state.blessingBody || '';
  }

  _renderAmbientCode() {
    const list = this.el.codeLinesList;
    list.innerHTML = '';
    this.el.codeHeader.hidden = true;
    this.el.codeOverlay.classList.add('is-ambient');
    for (const item of AMBIENT_POETIC_CODE) {
      const li = document.createElement('li');
      li.className = item.cls;
      li.textContent = item.text || ' ';
      list.appendChild(li);
    }
  }

  setPanelOpen(force) {
    const isOpen =
      typeof force === 'boolean'
        ? force
        : !this.el.settingsPanel.classList.contains('is-open');
    if (isOpen) this.setPhotoDrawerOpen(false);
    this.el.settingsPanel.classList.toggle('is-open', isOpen);
    document.body.classList.toggle('is-panel-open', isOpen);
    this.el.togglePanelBtn.setAttribute('aria-expanded', String(isOpen));
    this.el.togglePanelBtn.classList.toggle('is-active', isOpen);
    this._syncOverlayVisibility();
  }

  setPhotoDrawerOpen(force) {
    const isOpen =
      typeof force === 'boolean'
        ? force
        : !this.el.photoDrawer.classList.contains('is-open');
    if (isOpen && this.el.settingsPanel.classList.contains('is-open')) {
      this.el.settingsPanel.classList.remove('is-open');
      this.el.togglePanelBtn.setAttribute('aria-expanded', 'false');
      this.el.togglePanelBtn.classList.remove('is-active');
    }
    this.el.photoDrawer.classList.toggle('is-open', isOpen);
    document.body.classList.toggle(
      'is-panel-open',
      isOpen || this.el.settingsPanel.classList.contains('is-open')
    );
    this.el.togglePhotoDrawerBtn.setAttribute('aria-expanded', String(isOpen));
    this.el.togglePhotoDrawerBtn.classList.toggle('is-active', isOpen);
    this._syncOverlayVisibility();
  }

  _syncOverlayVisibility() {
    const anyDrawerOpen =
      this.el.settingsPanel.classList.contains('is-open') ||
      this.el.photoDrawer.classList.contains('is-open');
    const pipOpen = !this.el.webcamCard.hidden;
    const hideBlessing = !this.state.showBlessingCard || anyDrawerOpen || pipOpen;
    this.el.blessingCard.classList.toggle('is-hidden', hideBlessing);

    const isIntro = document.body.classList.contains('is-intro');
    const showCode = isIntro || this.state.showAmbientCode;
    this.el.codeOverlay.classList.toggle('is-visible', showCode);
  }

  setIntroMode(active) {
    document.body.classList.toggle('is-intro', active);
    if (active) {
      this.el.codeHeader.hidden = false;
      this.el.codeOverlay.classList.remove('is-ambient');
      this.renderCodeLines(0);
      this.setMerryReveal(0);
    } else {
      this._renderAmbientCode();
      this.setMerryReveal(1);
    }
    this._syncOverlayVisibility();
  }

  renderCodeLines(count) {
    const list = this.el.codeLinesList;
    list.innerHTML = '';
    const clamped = Math.min(count, NOEL_CODE_LINES.length);
    for (let i = 0; i < clamped; i++) {
      const item = NOEL_CODE_LINES[i];
      const li = document.createElement('li');
      li.className = item.cls;
      if (i === clamped - 1 && document.body.classList.contains('is-intro')) {
        li.classList.add('is-cursor');
      }
      li.textContent = item.text || ' ';
      list.appendChild(li);
    }
  }

  setMerryReveal(progress) {
    const p = Math.max(0, Math.min(1, progress));
    if (p <= 0.005) {
      this.el.merryBanner.style.opacity = '0';
      this.el.merryBanner.style.clipPath = 'inset(0 100% 0 0)';
    } else if (p >= 0.995) {
      this.el.merryBanner.style.opacity = '1';
      this.el.merryBanner.style.clipPath = 'none';
    } else {
      const rightInset = Math.max(0, (1 - p) * 100);
      this.el.merryBanner.style.opacity = String(Math.min(1, p * 1.45));
      this.el.merryBanner.style.clipPath = `inset(0 ${rightInset.toFixed(1)}% 0 0)`;
    }
  }

  setPanoramaActive(active) {
    document.body.classList.toggle('is-panorama', active);
    this.el.panoramaBtn.classList.toggle('is-active', active);
    this.el.panoramaBtn.setAttribute('aria-pressed', String(active));
    const span = this.el.panoramaBtn.querySelector('.btn-label');
    if (span) span.textContent = active ? '近景' : '远眺';
  }

  syncFromState() {
    this._renderEditorialCopy();
    this._renderMerryBanner();
    this._syncPhotoStyleButtons();
    this._syncPhotoLimitButtons();

    this.el.inputDateBadge.value = this.state.dateBadge || '12 — 25';
    this.el.inputMerryText.value = (this.state.merryText || 'Merry\nChristmas').replace(/\n/g, ' / ');
    this.el.inputFireworkText.value = this.state.fireworkText;
    this.el.inputBlessingEyebrow.value = this.state.blessingEyebrow;
    this.el.inputBlessingLead.value = this.state.blessingLead;
    this.el.inputBlessingHero1.value = this.state.blessingHero1;
    this.el.inputBlessingHero2.value = this.state.blessingHero2;
    this.el.inputBlessingBody.value = this.state.blessingBody;
    this.el.cameraPresetSelect.value = this.state.cameraPreset;
    this._syncOverlayVisibility();

    const modeCfg = MODES[this.state.mode] || MODES.tree;
    this.el.modeEnTitle.textContent = modeCfg.enTitle;
    this.el.modeZhSub.textContent = modeCfg.zhSubtitle;
    this.el.modeButtons.forEach((btn) => {
      const active = btn.dataset.mode === this.state.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const theme = THEMES[this.state.theme] || THEMES.nebulaViolet;
    document.documentElement.dataset.theme = theme.id;
    this.el.themeButtons.forEach((btn) => {
      const active = btn.dataset.theme === this.state.theme;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    this._syncAllSliders();

    this.el.toggles.forEach((btn) => {
      const key = btn.dataset.setting;
      if (key in this.state) this._syncSwitchButton(btn, Boolean(this.state[key]));
    });
  }

  renderPhotoGallery(photos, hasCustomPhotos = false) {
    this.photos = photos;
    const count = photos.length;
    this.el.photoStatus.textContent = hasCustomPhotos
      ? `已导入 ${count} 张我的照片 · 点击任意卡片即可细赏`
      : `已内置 ${count} 张星光回忆 · 聚拢态默认点缀精选 5 张`;
    this.el.resetPhotosBtn.hidden = !hasCustomPhotos;

    this.el.galleryGrid.innerHTML = '';
    const frag = document.createDocumentFragment();
    photos.forEach((photo, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thumb-card';
      btn.title = photo.title || `照片 ${idx + 1}`;
      btn.setAttribute('aria-label', `查看照片 ${idx + 1}：${photo.title || ''}`);

      const img = document.createElement('img');
      img.src = photo.url;
      img.alt = photo.title || `回忆照片 ${idx + 1}`;
      img.loading = 'lazy';
      btn.appendChild(img);

      btn.addEventListener('click', () => {
        this.setPhotoDrawerOpen(false);
        this.callbacks.onThumbClick?.(idx);
      });
      frag.appendChild(btn);
    });
    this.el.galleryGrid.appendChild(frag);
  }

  openPhotoModal(index) {
    if (!this.photos.length) return;
    this.modalIndex = ((index % this.photos.length) + this.photos.length) % this.photos.length;
    this._renderModalPhoto();
    if (!this.el.dialog.open) {
      this.el.dialog.removeAttribute('data-closing');
      this.el.dialog.showModal();
    }
  }

  async _closeDialogGracefully(dialog) {
    if (!dialog?.open) return;
    if (!supportsTopLayerExit()) {
      dialog.setAttribute('data-closing', '');
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 450)),
        ]);
      }
      if (!dialog.hasAttribute('data-closing')) return;
      dialog.removeAttribute('data-closing');
    }
    dialog.close();
  }

  closePhotoModal() {
    return this._closeDialogGracefully(this.el.dialog);
  }

  openShareModal(shareOpts) {
    this._shareOpts = typeof shareOpts === 'string'
      ? { publicUrl: shareOpts, lanUrl: '', isLanHttps: false, showLanSwitch: false }
      : shareOpts;
    this._shareTargetMode = 'public';
    this.el.shareTargetTabs.hidden = !this._shareOpts.showLanSwitch;
    this.el.nativeShareBtn.hidden = typeof navigator.share !== 'function';
    this._renderShareTarget();

    if (!this.el.shareDialog.open) {
      this.el.shareDialog.removeAttribute('data-closing');
      this.el.shareDialog.showModal();
    }
  }

  _renderShareTarget() {
    const opts = this._shareOpts || {};
    const useLan = this._shareTargetMode === 'lan' && Boolean(opts.lanUrl);
    const url = useLan ? opts.lanUrl : opts.publicUrl || '';
    this._currentShareUrl = url;
    this.el.shareUrlInput.value = url;

    this.el.shareTargetBtns.forEach((btn) => {
      const active = btn.dataset.shareTarget === (useLan ? 'lan' : 'public');
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    this.el.shareHintText.textContent = useLan
      ? '同一 Wi-Fi 下用手机/平板相机直接扫码打开（局域网 HTTPS 支持手势，首次点「继续访问」）。对方打开无任何编辑提醒。'
      : '永久公网 HTTPS 链接，可直接发给异地朋友或手机相机扫码打开（无需开电脑、支持手机手势、无任何修改祝福提醒）。';

    try {
      const qr = qrcode(0, 'M');
      qr.addData(url, 'Byte');
      qr.make();
      this.el.shareQrBox.innerHTML = qr.createSvgTag({ scalable: true, margin: 2 });
    } catch {
      this.el.shareQrBox.textContent = '链接过长，请直接点击下方按钮复制分享';
    }
  }

  closeShareModal() {
    return this._closeDialogGracefully(this.el.shareDialog);
  }

  stepPhoto(delta) {
    if (!this.photos.length) return;
    this.modalIndex =
      ((this.modalIndex + delta) % this.photos.length + this.photos.length) % this.photos.length;
    this._renderModalPhoto();
  }

  _renderModalPhoto() {
    const photo = this.photos[this.modalIndex];
    if (!photo) return;
    this.el.modalImg.src = photo.url;
    this.el.modalImg.alt = photo.title || `回忆照片 ${this.modalIndex + 1}`;
    this.el.modalCaption.textContent = photo.title || `珍贵瞬间 #${this.modalIndex + 1}`;
    this.el.modalDate.textContent = photo.date || 'MERRY CHRISTMAS';
    this.el.modalCounter.textContent = `${this.modalIndex + 1} / ${this.photos.length}`;
  }

  setGestureActive(active) {
    this.el.webcamCard.hidden = !active;
    this.el.gestureBtn.classList.toggle('is-active', active);
    this.el.gestureBtn.setAttribute('aria-pressed', String(active));
    const span = this.el.gestureBtn.querySelector('.btn-label');
    if (span) span.textContent = window.innerWidth <= 768 ? '手势' : active ? '关手势' : '手势';
    this._syncOverlayVisibility();
  }

  updateWebcamLayout({ width, height, facingMode }) {
    if (width && height) {
      this.el.webcamCard.style.aspectRatio = `${width} / ${height}`;
      this.el.webcamCard.classList.toggle('is-portrait', height > width);
    }
    this.el.webcamCard.classList.toggle('is-rear', facingMode === 'environment');
  }

  setGestureBadge(text) {
    this.el.webcamBadge.textContent = text;
  }

  setMusicActive(active) {
    this.el.musicBtn.classList.toggle('is-active', active);
    this.el.musicBtn.setAttribute('aria-pressed', String(active));
  }

  showToast(message, durationMs = 2800) {
    if (!message) return;
    this.el.toast.textContent = message;
    this.el.toast.classList.add('is-visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = window.setTimeout(() => {
      this.el.toast.classList.remove('is-visible');
    }, durationMs);
  }
}
