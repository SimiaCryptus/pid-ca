/**
 * ui.js — control panel, playback controls, painting, presets (§7.7, §9).
 *
 * Controls are generated from the schema in config.js, so a new parameter
 * needs no UI code: declare it in SCHEMA and it appears here.
 */

import {
  SCHEMA,
  GROUPS,
  toHashString,
  diffFromDefaults,
  COLOR_PRESETS,
  defaultColors,
} from './config.js';
import { themeFromConfig, buildStatePalette, rgbCss } from './renderer.js';
import { normalizeMask } from './grid.js';
import {
  parsePalette,
  PALETTE_PRESETS,
  MAX_PALETTE,
  unitToHex,
  luminance,
  sortPaletteByLuminance,
} from './dither.js';

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

export class UI {
  constructor({
    config,
    simulation,
    renderer,
    canvas,
    panelRoot,
    toolbarRoot,
    statusRoot,
    legendRoot,
    presets = [],
  }) {
    this.config = config;
    this.sim = simulation;
    this.renderer = renderer;
    this.canvas = canvas;
    this.panel = panelRoot;
    this.toolbar = toolbarRoot;
    this.statusRoot = statusRoot;
    this.legendRoot = legendRoot;
    this.presets = presets;

    this.controls = new Map();
    this.sections = new Map();
    this._statusFields = {};
    this._statusMode = null;
    this._applying = false;
    this._expConfig = null;
    this._presetIds = null;

    this._buildToolbar();
    this._buildStatus();
    this._buildPanel();
    this._bindPainting();
    this._bindKeys();

    this.config.subscribe(() => this.syncFromConfig());
    this.sim.on('running', () => this._updatePlayButton());
    this.sim.on('reset', () => this.updateStatus());
    // Colour targets load asynchronously; keep the read-out in step.
    this.sim.on('paint', (payload) => {
      if (payload && payload.dither && this._ditherInfo) {
        this._ditherInfo.textContent = this.sim.ditherImageInfo || '';
      }
    });

    this.syncFromConfig();
    this._updatePlayButton();
    this.updateStatus();

    this._autoFitCanvas = true;
    this.fitCanvasToSpace();
    if (typeof ResizeObserver !== 'undefined') {
      const stage = this.canvas.closest('.exp-stage') || this.canvas.parentElement;
      if (stage) {
        this._resizeObserver = new ResizeObserver(() => {
          if (this._autoFitCanvas) this.fitCanvasToSpace();
        });
        this._resizeObserver.observe(stage);
      }
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => {
        if (this._autoFitCanvas) this.fitCanvasToSpace();
      });
    }
  }

  setExperimentConfig(expConfig, presetIds = null) {
    this._expConfig = expConfig;
    this._presetIds = presetIds;
  }

  /**
   * Measure the available stage space in the viewport and resize the canvas
   * (both backing cellSize and CSS display width) to fill it while keeping
   * the grid's aspect ratio intact.
   */
  fitCanvasToSpace() {
    const stage = this.canvas.closest('.exp-stage');
    const wrap = this.canvas.parentElement;
    if (!wrap || typeof window === 'undefined') return;

    let availW;
    let availH;
    if (stage) {
      const stageStyle = window.getComputedStyle(stage);
      const sPadX =
        (parseFloat(stageStyle.paddingLeft) || 0) + (parseFloat(stageStyle.paddingRight) || 0);
      const sPadY =
        (parseFloat(stageStyle.paddingTop) || 0) + (parseFloat(stageStyle.paddingBottom) || 0);
      const wrapStyle = window.getComputedStyle(wrap);
      const wPadX =
        (parseFloat(wrapStyle.paddingLeft) || 0) +
        (parseFloat(wrapStyle.paddingRight) || 0) +
        (parseFloat(wrapStyle.borderLeftWidth) || 0) +
        (parseFloat(wrapStyle.borderRightWidth) || 0);
      const wPadY =
        (parseFloat(wrapStyle.paddingTop) || 0) +
        (parseFloat(wrapStyle.paddingBottom) || 0) +
        (parseFloat(wrapStyle.borderTopWidth) || 0) +
        (parseFloat(wrapStyle.borderBottomWidth) || 0);
      availW = Math.max(160, stage.clientWidth - sPadX - wPadX);
      availH = Math.max(160, stage.clientHeight - sPadY - wPadY);
    } else {
      const wrapStyle = window.getComputedStyle(wrap);
      const padX =
        (parseFloat(wrapStyle.paddingLeft) || 0) +
        (parseFloat(wrapStyle.paddingRight) || 0) +
        (parseFloat(wrapStyle.borderLeftWidth) || 0) +
        (parseFloat(wrapStyle.borderRightWidth) || 0);
      const padY =
        (parseFloat(wrapStyle.paddingTop) || 0) +
        (parseFloat(wrapStyle.paddingBottom) || 0) +
        (parseFloat(wrapStyle.borderTopWidth) || 0) +
        (parseFloat(wrapStyle.borderBottomWidth) || 0);
      const wrapRect = wrap.getBoundingClientRect();
      availW = Math.max(240, wrap.clientWidth - padX);
      const statusH = this.statusRoot ? this.statusRoot.getBoundingClientRect().height : 28;
      const legendH = this.legendRoot ? this.legendRoot.getBoundingClientRect().height : 24;
      const bottomReserve = Math.max(72, statusH + legendH + 36);
      const topOffset = Math.max(0, wrapRect.top);
      availH = Math.max(240, window.innerHeight - topOffset - padY - bottomReserve);
    }

    const gw = Math.max(1, this.config.get('gridWidth') | 0);
    const gh = Math.max(1, this.config.get('gridHeight') | 0);
    const scale = Math.min(availW / gw, availH / gh);
    if (!Number.isFinite(scale) || scale <= 0) return;

    const fitCellSize = Math.max(1, Math.min(24, Math.floor(scale)));
    const displayWidth = Math.max(gw, Math.floor(gw * scale));
    this.renderer.setDisplayWidth(displayWidth);
    if (this.config.get('cellSize') !== fitCellSize) {
      this.config.set('cellSize', fitCellSize);
    }
  }

  // -------------------------------------------------------------- toolbar
  _hudButton(icon, label, cls, ariaLabel) {
    const btn = el('button', cls);
    btn.type = 'button';
    btn.setAttribute('aria-label', ariaLabel || label);
    btn.append(document.createTextNode(icon + ' '));
    btn.appendChild(el('span', 'exp-hide-mobile', label));
    return btn;
  }

  _buildToolbar() {
    this.toolbar.textContent = '';

    this.playButton = this._hudButton(
      '▶',
      'Play',
      'exp-hud-btn exp-btn-primary',
      'Play or pause simulation'
    );
    this.playButton.addEventListener('click', () => this.sim.toggle());

    const stepBtn = this._hudButton('⏭', 'Step', 'exp-hud-btn', 'Step forward one tick');
    stepBtn.addEventListener('click', () => {
      this.sim.pause();
      this.sim.step();
    });

    const resetBtn = this._hudButton('↺', 'Reset', 'exp-hud-btn', 'Reset simulation');
    resetBtn.addEventListener('click', () => this.sim.reset());

    const clearBtn = this._hudButton(
      '✕',
      'Clear',
      'exp-hud-btn exp-hide-mobile',
      'Clear grid'
    );
    clearBtn.addEventListener('click', () => this.sim.clear());

    const reseedBtn = this._hudButton(
      '🎲',
      'Reseed',
      'exp-hud-btn exp-hide-mobile',
      'Randomize seed and reset'
    );
    reseedBtn.addEventListener('click', () => {
      this.config.set('seed', Math.floor(Math.random() * 1000000));
      this.sim.reset();
    });

    const fullscreenBtn = this._hudButton(
      '⛶',
      'Fullscreen',
      'exp-hud-btn exp-hide-mobile',
      'Toggle fullscreen'
    );
    fullscreenBtn.addEventListener('click', () => this._toggleFullscreen());
    document.addEventListener('fullscreenchange', () => {
      const active = Boolean(document.fullscreenElement);
      const label = fullscreenBtn.querySelector('.exp-hide-mobile');
      if (label) label.textContent = active ? 'Exit' : 'Fullscreen';
    });
    this.fullscreenButton = fullscreenBtn;

    this.toolbar.append(this.playButton, stepBtn, resetBtn, clearBtn, reseedBtn, fullscreenBtn);
  }
  _toggleFullscreen() {
    const stage =
      this.canvas.closest('.exp-stage') ||
      this.canvas.closest('.stage') ||
      this.canvas.parentElement;
    if (!stage) return;
    if (!document.fullscreenElement) {
      const request =
        stage.requestFullscreen || stage.webkitRequestFullscreen || stage.msRequestFullscreen;
      if (request) request.call(stage);
    } else {
      const exit =
        document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
      if (exit) exit.call(document);
    }
  }

  _updatePlayButton() {
    const icon = this.sim.running ? '⏸' : '▶';
    const text = this.sim.running ? 'Pause' : 'Play';
    this.playButton.textContent = '';
    this.playButton.append(document.createTextNode(icon + ' '));
    this.playButton.appendChild(el('span', 'exp-hide-mobile', text));
  }

  // --------------------------------------------------------------- status
  /** Status read-outs differ per domain (PID error metrics vs. gate census). */
  _statusFieldSpec(mode) {
    if (mode === 'pid') {
      return [
        ['step', 'step'],
        ['rate', 'steps/s'],
        ['active', 'active'],
        ['err', 'mean |e|'],
        ['energy', 'Σe²'],
        ['integral', 'mean I'],
      ];
    }
    if (mode === 'dither') {
      return [
        ['step', 'step'],
        ['rate', 'steps/s'],
        ['err', 'mean |e|'],
        ['energy', 'Σe²'],
        ['integral', 'mean I'],
        ['delta', 'global Δ'],
        ['gridColor', 'grid mean'],
        ['targetColor', 'target mean'],
      ];
    }
    const fields = [
      ['step', 'step'],
      ['rate', 'steps/s'],
      ['firing', 'firing'],
      ['refractory', 'refractory'],
      ['meanV', 'mean V'],
    ];
    if (mode === 'pid-homeostat') fields.push(['integral', 'mean I']);
    return fields;
  }

  _buildStatus(mode = this.config.get('mode')) {
    this._statusMode = mode;
    this._statusFields = {};
    const fields = this._statusFieldSpec(mode);
    this.statusRoot.textContent = '';
    for (const [key, label] of fields) {
      const item = el('div', 'stat');
      item.appendChild(el('span', 'stat-label', label));
      const value = el('span', 'stat-value', '–');
      item.appendChild(value);
      this._statusFields[key] = value;
      this.statusRoot.appendChild(item);
    }
  }

  updateStatus() {
    const s = this.sim.stats;
    const f = this._statusFields;
    if (f.step) f.step.textContent = String(s.step);
    if (f.rate) f.rate.textContent = this.sim.running ? this.sim.measuredRate.toFixed(1) : '0.0';
    if (f.active) f.active.textContent = (s.activeFraction * 100).toFixed(1) + '%';
    if (f.err) f.err.textContent = s.meanAbsError.toFixed(3);
    if (f.energy) f.energy.textContent = s.energy.toFixed(0);
    if (f.integral) f.integral.textContent = s.meanIntegral.toFixed(3);
    if (f.firing) f.firing.textContent = ((s.firingFraction || 0) * 100).toFixed(2) + '%';
    if (f.refractory)
      f.refractory.textContent = ((s.refractoryFraction || 0) * 100).toFixed(2) + '%';
    if (f.meanV) f.meanV.textContent = (s.meanV || 0).toFixed(2);
    if (f.delta) f.delta.textContent = (s.globalDelta || 0).toFixed(4);
    if (f.gridColor) this._colorStat(f.gridColor, s.gridMean);
    if (f.targetColor) this._colorStat(f.targetColor, s.targetMean);
  }
  /** Status swatch: hex text on a chip filled with the colour itself. */
  _colorStat(node, rgb) {
    if (!rgb) return;
    const hex = unitToHex(rgb);
    node.textContent = hex;
    node.style.background = hex;
    node.style.color = luminance(rgb) > 0.5 ? '#111' : '#fff';
    node.style.padding = '0 5px';
    node.style.borderRadius = '3px';
  }

  // ---------------------------------------------------------------- panel
  _makeExpSection(title, sectionId, open = false) {
    const details = el('details', 'exp-section');
    details.dataset.sectionId = sectionId;
    if (open) details.open = true;
    const summary = el('summary', 'exp-section-summary', title);
    const body = el('div', 'exp-section-body');
    details.append(summary, body);
    return { details, body };
  }

  _tabForGroup(group) {
    if (group === 'Painting') return 'tools';
    if (group === 'Display' || group === 'Colours') return 'vis';
    return 'sim';
  }

  _sectionIdForGroup(group) {
    return (
      'group-' +
      group
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    );
  }

  _buildPanel() {
    this.sections.clear();

    const simMount = this.panel.querySelector('#panel-sim');
    const toolsMount = this.panel.querySelector('#panel-tools');
    const visMount = this.panel.querySelector('#vis-controls') || this.panel.querySelector('#panel-vis');
    const embedMount = this.panel.querySelector('#panel-embed');
    const tabbed = Boolean(simMount && toolsMount && visMount && embedMount);

    const existingFavSection = simMount
      ? simMount.querySelector('[data-section-id="favorites"]')
      : null;

    if (tabbed) {
      simMount.textContent = '';
      toolsMount.textContent = '';
      visMount.textContent = '';
      embedMount.textContent = '';
    } else {
      this.panel.textContent = '';
    }

    const mountTarget = (tab) => {
      if (!tabbed) return this.panel;
      if (tab === 'tools') return toolsMount;
      if (tab === 'vis') return visMount;
      if (tab === 'embed') return embedMount;
      return simMount;
    };

    const { presetSection, shareSection } = this._buildPresetAndShareSections();
    mountTarget('sim').appendChild(presetSection);
    if (existingFavSection) mountTarget('sim').appendChild(existingFavSection);
    mountTarget('embed').appendChild(shareSection);
    mountTarget('embed').appendChild(this._buildEmbedSection());

    const defaultOpenGroups = new Set(['Model', 'Painting', 'Display']);

    for (const group of GROUPS) {
      const keys = Object.keys(SCHEMA).filter((k) => SCHEMA[k].group === group);
      if (!keys.length) continue;
      const { details, body } = this._makeExpSection(
        group,
        this._sectionIdForGroup(group),
        defaultOpenGroups.has(group)
      );
      for (const key of keys) body.appendChild(this._buildControl(key, SCHEMA[key]));
      if (group === 'Painting') body.appendChild(this._buildTargetFieldTools());
      if (group === 'Target') body.appendChild(this._buildTextFieldTools());
      if (group === 'Colours') body.appendChild(this._buildColorTools());
      if (group === 'Dither (colour target)') body.appendChild(this._buildDitherTools());
      this.sections.set(group, details);
      mountTarget(this._tabForGroup(group)).appendChild(details);
    }

    if (tabbed) {
      mountTarget('tools').appendChild(this._buildQuickActionsSection());
    }

    const existingErr = this.panel.querySelector('#pidca-errors');
    if (existingErr) {
      this.errorBox = existingErr;
    } else {
      this.errorBox = el('p', 'pidca-errors');
      this.panel.appendChild(this.errorBox);
    }

    this._bindFooterActions();
  }

  _buildQuickActionsSection() {
    const { details, body } = this._makeExpSection('Grid Actions', 'grid-actions', false);
    const group = el('div', 'exp-btn-group');
    const clearBtn = el('button', 'exp-btn', '✕ Clear grid');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', () => this.sim.clear());
    const reseedBtn = el('button', 'exp-btn', '🎲 Reseed');
    reseedBtn.type = 'button';
    reseedBtn.addEventListener('click', () => {
      this.config.set('seed', Math.floor(Math.random() * 1000000));
      this.sim.reset();
    });
    const fsBtn = el('button', 'exp-btn', '⛶ Fullscreen');
    fsBtn.type = 'button';
    fsBtn.addEventListener('click', () => this._toggleFullscreen());
    group.append(clearBtn, reseedBtn, fsBtn);
    body.appendChild(group);
    return details;
  }

  _bindFooterActions() {
    const resetDefaultsBtn = this.panel.querySelector('#btn-reset-defaults');
    if (resetDefaultsBtn) {
      resetDefaultsBtn.addEventListener('click', () => {
        if (this._expConfig) {
          this._autoFitCanvas = true;
          this._expConfig.resetDefaults({ push: true });
          return;
        }
        this.config.loadJSON({});
        this.sim.reset();
        this._autoFitCanvas = true;
        this.fitCanvasToSpace();
        if (window.ExperimentUI) window.ExperimentUI.toast('Reset to defaults');
      });
    }
    const copyShareBtn = this.panel.querySelector('#btn-copy-share');
    if (copyShareBtn) {
      copyShareBtn.addEventListener('click', () => this._copyShareLink(copyShareBtn));
    }
  }

  async _copyShareLink(btn) {
    let url;
    if (this._expConfig) {
      url = await this._expConfig.buildShareUrl();
    } else {
      const hash = toHashString(this.config.toJSON());
      history.replaceState(null, '', '#' + hash);
      url = location.href;
    }
    const orig = btn.textContent;
    try {
      await navigator.clipboard.writeText(url);
      btn.textContent = 'Copied!';
      if (window.ExperimentUI) window.ExperimentUI.toast('Share link copied');
    } catch (err) {
      btn.textContent = 'URL updated';
    }
    setTimeout(() => {
      btn.textContent = orig;
    }, 1400);
  }
  /** Bulk actions for the painted target field (§3.2). */
  _buildTargetFieldTools() {
    const row = el('div', 'exp-btn-group');
    const fillT = el('button', 'exp-btn', 'Fill field with T');
    fillT.type = 'button';
    fillT.title = 'Reset every cell of the painted target field to the global scalar T';
    fillT.addEventListener('click', () => this.sim.fillTargetField(this.config.get('target')));
    const fillValue = el('button', 'exp-btn', 'Fill with paint value');
    fillValue.type = 'button';
    fillValue.addEventListener('click', () =>
      this.sim.fillTargetField(this.config.get('targetPaintValue'))
    );
    const clearT = el('button', 'exp-btn', 'Clear T');
    clearT.type = 'button';
    clearT.title = 'Set target field to 0 everywhere';
    clearT.addEventListener('click', () => this.sim.fillTargetField(0));
    const use = el('button', 'exp-btn', 'Use painted field');
    use.type = 'button';
    use.title = 'Set Target mode = painted so the drawn field drives the model';
    use.addEventListener('click', () => this.config.set('targetMode', 'painted'));
    const show = el('button', 'exp-btn', 'Show T overlay');
    show.type = 'button';
    show.addEventListener('click', () => {
      const isTarget = this.config.get('overlay') === 'target';
      this.config.set('overlay', isTarget ? 'none' : 'target');
    });
    this._toggleTargetOverlayBtn = show;
    row.append(fillT, fillValue, clearT, use, show);
    this._targetToolsRow = row;
    return row;
  }
  /** Actions for the text-driven target field (§3.2). */
  _buildTextFieldTools() {
    const row = el('div', 'exp-btn-group');
    const rerender = el('button', 'exp-btn', 'Re-render text');
    rerender.type = 'button';
    rerender.title = 'Rasterise the text block into T(c) again';
    rerender.addEventListener('click', () => this.sim.renderTextField());
    const show = el('button', 'exp-btn', 'Show T overlay');
    show.type = 'button';
    show.addEventListener('click', () => {
      const isTarget = this.config.get('overlay') === 'target';
      this.config.set('overlay', isTarget ? 'none' : 'target');
    });
    this._textOverlayBtn = show;
    const freeze = el('button', 'exp-btn', 'Freeze as painted');
    freeze.type = 'button';
    freeze.title = 'Keep the rendered glyphs but switch to the painted field so you can edit them';
    freeze.addEventListener('click', () =>
      this.config.patch({ targetMode: 'painted', paintLayer: 'target' })
    );
    const info = el('span', 'exp-note', '');
    this._textInfo = info;
    row.append(rerender, show, freeze, info);
    this._textToolsRow = row;
    return row;
  }
  /**
   * Palette presets + reset. Colours are ordinary config keys, so whatever is
   * applied here also travels in share links and in the embed snippet (§7.8).
   */
  _buildColorTools() {
    const row = el('div', 'exp-btn-group');
    const select = el('select', 'exp-select');
    select.style.flex = '1 1 150px';
    select.style.width = 'auto';
    COLOR_PRESETS.forEach((preset, index) => {
      const option = el('option');
      option.value = String(index);
      option.textContent = preset.name;
      select.appendChild(option);
    });
    const apply = el('button', 'exp-btn', 'Apply palette');
    apply.type = 'button';
    apply.addEventListener('click', () => {
      const preset = COLOR_PRESETS[Number(select.value)];
      if (!preset) return;
      this.config.patch({ ...defaultColors(), ...preset.colors });
    });
    const reset = el('button', 'exp-btn', 'Reset colours');
    reset.type = 'button';
    reset.addEventListener('click', () => this.config.patch(defaultColors()));
    row.append(select, apply, reset);
    return row;
  }
  /**
   * Dither-CA tools (§11): image upload (kept out of the config — only the
   * URL travels), clear, palette extraction and a target-overlay toggle.
   */
  _buildDitherTools() {
    const row = el('div', 'exp-btn-group');
    const file = el('input');
    file.type = 'file';
    file.accept = 'image/*';
    file.style.display = 'none';
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        this.sim.setDitherImage(img, f.name);
        if (this.config.get('ditherSource') !== 'image') this.config.set('ditherSource', 'image');
        else this.syncFromConfig();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        this._showErrors(['could not decode image "' + f.name + '"']);
      };
      img.src = url;
      file.value = '';
    });
    const upload = el('button', 'exp-btn exp-btn-primary', 'Upload image…');
    upload.type = 'button';
    upload.title =
      'Use a picture from your computer as the colour target (not stored in share links)';
    upload.addEventListener('click', () => file.click());
    const clear = el('button', 'exp-btn', 'Clear image');
    clear.type = 'button';
    clear.addEventListener('click', () => {
      this.sim.clearDitherImage();
      this.syncFromConfig();
    });
    const extract = el('button', 'exp-btn', 'Palette from target');
    extract.type = 'button';
    extract.title = 'k-means the current colour target into as many colours as the palette has now';
    extract.addEventListener('click', () => {
      const k = parsePalette(this.config.get('ditherPalette')).length;
      const pal = this.sim.extractPalette(k);
      if (pal) this.config.set('ditherPalette', pal.join(','));
    });
    const show = el('button', 'exp-btn', 'Show target');
    show.type = 'button';
    show.addEventListener('click', () => {
      const isTarget = this.config.get('overlay') === 'target';
      this.config.set('overlay', isTarget ? 'none' : 'target');
    });
    this._ditherOverlayBtn = show;
    const info = el('span', 'exp-note', '');
    this._ditherInfo = info;
    row.append(file, upload, clear, extract, show, info);
    return row;
  }

  _buildPresetAndShareSections() {
    const { details: presetSection, body } = this._makeExpSection('Presets', 'presets', true);

    const select = el('select', 'exp-select pidca-ctl-select');
    select.setAttribute('aria-label', 'Preset');
    this.presets.forEach((preset, index) => {
      const option = el('option');
      option.value = String(index);
      option.textContent = preset.name;
      select.appendChild(option);
    });
    body.appendChild(select);

    const description = el(
      'p',
      'exp-note',
      this.presets.length ? this.presets[0].description || '' : ''
    );
    select.addEventListener('change', () => {
      const preset = this.presets[Number(select.value)];
      description.textContent = preset ? preset.description || '' : '';
    });
    body.appendChild(description);

    const row = el('div', 'exp-btn-group');
    const loadBtn = el('button', 'exp-btn exp-btn-primary', 'Load preset');
    loadBtn.type = 'button';
    loadBtn.addEventListener('click', () => {
      const idx = Number(select.value);
      const preset = this.presets[idx];
      if (!preset) return;
      if (this._expConfig && this._presetIds && this._presetIds[idx]) {
        this._autoFitCanvas = true;
        this._expConfig.applyPreset(this._presetIds[idx], { push: true });
        return;
      }
      // Presets that do not name a `mode` are PID-domain presets.
      const patch = { ...preset.config };
      if (patch.mode === undefined) patch.mode = 'pid';
      // Legacy presets may still describe the state space by cardinality.
      if (patch.stateCardinality !== undefined && patch.stateMax === undefined) {
        patch.stateMin = 0;
        patch.stateMax = Math.max(1, Math.round(patch.stateCardinality) - 1);
        delete patch.stateCardinality;
      }
      this.config.patch(patch);
      this.sim.reset();
      this._autoFitCanvas = true;
      this.fitCanvasToSpace();
    });
    row.append(loadBtn);
    body.appendChild(row);

    const { details: shareSection, body: shareBody } = this._makeExpSection(
      'Share & JSON',
      'share-json',
      true
    );

    const shareBtn = el('button', 'exp-btn', 'Copy share link');
    shareBtn.type = 'button';
    shareBtn.addEventListener('click', () => this._copyShareLink(shareBtn));
    shareBody.appendChild(shareBtn);

    const textarea = el('textarea', 'pidca-textarea');
    textarea.rows = 7;
    textarea.spellcheck = false;
    textarea.placeholder = 'Configuration JSON (export / import)';
    shareBody.appendChild(textarea);

    const ioRow = el('div', 'exp-btn-group');
    const exportBtn = el('button', 'exp-btn', 'Export JSON');
    exportBtn.type = 'button';
    exportBtn.addEventListener('click', () => {
      textarea.value = JSON.stringify(this.config.toJSON(), null, 2);
    });
    const importBtn = el('button', 'exp-btn', 'Import JSON');
    importBtn.type = 'button';
    importBtn.addEventListener('click', async () => {
      if (this._expConfig) {
        const res = await this._expConfig.importFromText(textarea.value, { push: true });
        if (!res.ok) this._showErrors(['could not import: ' + res.error]);
        else this._showErrors(this.config.errors);
        return;
      }
      try {
        const parsed = JSON.parse(textarea.value);
        const errors = this.config.loadJSON(parsed);
        this.sim.reset();
        this._showErrors(errors);
      } catch (err) {
        this._showErrors(['could not parse JSON: ' + err.message]);
      }
    });
    ioRow.append(exportBtn, importBtn);
    shareBody.appendChild(ioRow);

    return { presetSection, shareSection };
  }
  // ---------------------------------------------------------- embed widget
  /** Absolute URL of the embeddable module, resolved against this module. */
  _embedModuleUrl() {
    try {
      return new URL('./embed.js', import.meta.url).href;
    } catch (err) {
      return './js/embed.js';
    }
  }
  /**
   * Snippet generator (§7.8): emits a copy-pasteable `<div data-pidca>` +
   * `<script type="module">` pair carrying the current configuration diff.
   */
  embedSnippet() {
    const o = this._embedOpts;
    const cfg = diffFromDefaults(this.config.toJSON());
    if (o.cellSize > 0) cfg.cellSize = o.cellSize;
    // Escape '<' so a stray "</script>" inside e.g. targetText cannot break out.
    const json = JSON.stringify(cfg).replace(/</g, '\\u003c');
    const attrs = [
      'data-pidca',
      'data-pidca-controls="' + o.controls + '"',
      'data-pidca-autoplay="' + o.autoplay + '"',
      'data-pidca-lazy="' + o.lazy + '"',
      'data-pidca-interactive="' + o.interactive + '"',
      'data-pidca-status="' + o.status + '"',
    ].join(' ');
    return [
      '<!-- PID-regulated cellular automaton — embedded widget -->',
      '<div ' + attrs + '>',
      '  <script type="application/json" data-pidca-config>' + json + '<\/script>',
      '</div>',
      '<script type="module" src="' + this._embedModuleUrl() + '"><\/script>',
    ].join('\n');
  }
  _refreshEmbedSnippet() {
    if (this._embedSnippetBox) this._embedSnippetBox.value = this.embedSnippet();
  }
  /** Open a throwaway page containing only the generated snippet. */
  _openEmbedPreview() {
    const doc =
      '<!doctype html><html><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>PID-CA embed preview</title></head>' +
      '<body style="background:#0b0f14;color:#d8e2ef;margin:0;padding:24px;' +
      'font:14px/1.5 ui-sans-serif,system-ui,sans-serif">' +
      '<h1 style="font-size:16px">Embedded widget preview</h1>' +
      this.embedSnippet() +
      '</body></html>';
    const url = URL.createObjectURL(new Blob([doc], { type: 'text/html' }));
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  _buildEmbedSection() {
    const { details: section, body } = this._makeExpSection('Embed widget', 'embed-widget', true);
    body.appendChild(
      el(
        'p',
        'exp-note',
        'Renders the current configuration on any page — no build step, just an ES module. ' +
          'The snippet updates automatically as you change parameters.'
      )
    );
    const opts = (this._embedOpts = {
      controls: 'minimal',
      autoplay: true,
      lazy: true,
      interactive: false,
      status: false,
      cellSize: 0,
    });
    const ctlRow = (labelText, node, hint) => {
      const row = el('div', 'exp-field pidca-ctl');
      row.appendChild(el('label', 'exp-field-label', labelText));
      const field = el('div', 'pidca-ctl-field');
      field.appendChild(node);
      row.appendChild(field);
      if (hint) row.appendChild(el('div', 'pidca-ctl-hint', hint));
      return row;
    };
    const controlsSel = el('select', 'exp-select pidca-ctl-select');
    for (const [value, label] of [
      ['none', 'No controls (display only)'],
      ['minimal', 'Play / step'],
      ['full', 'Full (play, step, reset, clear, speed)'],
    ]) {
      const option = el('option');
      option.value = value;
      option.textContent = label;
      controlsSel.appendChild(option);
    }
    controlsSel.value = opts.controls;
    controlsSel.addEventListener('change', () => {
      opts.controls = controlsSel.value;
      this._refreshEmbedSnippet();
    });
    body.appendChild(ctlRow('Controls', controlsSel));
    const checkbox = (key, labelText, hint) => {
      const row = el('label', 'exp-field exp-toggle');
      row.appendChild(el('span', 'exp-field-label', labelText));
      const box = el('input');
      box.type = 'checkbox';
      box.checked = opts[key];
      box.addEventListener('change', () => {
        opts[key] = box.checked;
        this._refreshEmbedSnippet();
      });
      row.appendChild(box);
      if (hint) row.title = hint;
      return row;
    };
    body.append(
      checkbox('autoplay', 'Autoplay'),
      checkbox('lazy', 'Start when scrolled into view'),
      checkbox('interactive', 'Allow painting'),
      checkbox('status', 'Show status read-out')
    );
    const cellNum = el('input', 'exp-input pidca-ctl-num');
    cellNum.type = 'number';
    cellNum.min = 0;
    cellNum.max = 24;
    cellNum.step = 1;
    cellNum.value = '0';
    cellNum.addEventListener('change', () => {
      const n = Math.round(Number(cellNum.value) || 0);
      opts.cellSize = Math.max(0, Math.min(24, n));
      cellNum.value = String(opts.cellSize);
      this._refreshEmbedSnippet();
    });
    body.appendChild(ctlRow('Cell size override (px)', cellNum, '0 = use the value above.'));
    const textarea = el('textarea', 'pidca-textarea');
    textarea.rows = 9;
    textarea.spellcheck = false;
    this._embedSnippetBox = textarea;
    body.appendChild(textarea);
    const row = el('div', 'exp-btn-group');
    const copyBtn = el('button', 'exp-btn exp-btn-primary', 'Copy snippet');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', async () => {
      this._refreshEmbedSnippet();
      try {
        await navigator.clipboard.writeText(textarea.value);
        copyBtn.textContent = 'Copied!';
      } catch (err) {
        textarea.select();
        copyBtn.textContent = 'Select + copy';
      }
      setTimeout(() => {
        copyBtn.textContent = 'Copy snippet';
      }, 1400);
    });
    const previewBtn = el('button', 'exp-btn', 'Preview in new tab');
    previewBtn.type = 'button';
    previewBtn.title = 'Opens a blank page containing only the generated snippet';
    previewBtn.addEventListener('click', () => this._openEmbedPreview());
    const urlBtn = el('button', 'exp-btn', 'Copy module URL');
    urlBtn.type = 'button';
    urlBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(this._embedModuleUrl());
        urlBtn.textContent = 'Copied!';
      } catch (err) {
        urlBtn.textContent = this._embedModuleUrl();
      }
      setTimeout(() => {
        urlBtn.textContent = 'Copy module URL';
      }, 1400);
    });
    row.append(copyBtn, previewBtn, urlBtn);
    body.appendChild(row);
    this._refreshEmbedSnippet();
    return section;
  }

  _buildControl(key, spec) {
    const isBool = spec.type === 'bool';
    const isSlider = !['bool', 'enum', 'mask', 'palette', 'text', 'color', 'textarea'].includes(
      spec.type
    );
    const row = el(
      'div',
      'exp-field pidca-ctl' + (isBool ? ' exp-toggle' : '') + (isSlider ? ' exp-slider-row' : '')
    );
    const label = el('label', 'exp-field-label', spec.label);
    label.setAttribute('for', 'ctl-' + key);
    if (spec.hint) label.dataset.tip = spec.hint;
    row.appendChild(label);

    const field = isBool ? row : el('div', 'pidca-ctl-field');
    let setValue;

    if (spec.type === 'bool') {
      const box = el('input');
      box.type = 'checkbox';
      box.id = 'ctl-' + key;
      box.addEventListener('change', () => this._push(key, box.checked));
      field.appendChild(box);
      setValue = (v) => {
        box.checked = Boolean(v);
      };
    } else if (spec.type === 'enum') {
      const select = el('select', 'exp-select pidca-ctl-select');
      select.id = 'ctl-' + key;
      for (const option of spec.options) {
        const opt = el('option');
        opt.value = String(option);
        opt.textContent =
          (spec.optionLabels && spec.optionLabels[String(option)]) || String(option);
        select.appendChild(opt);
      }
      select.addEventListener('change', () => {
        const match = spec.options.find((o) => String(o) === select.value);
        this._push(key, match);
      });
      field.appendChild(select);
      setValue = (v) => {
        select.value = String(v);
      };
    } else if (spec.type === 'mask') {
      // Binary convolution table: one toggle per relational link (§7.2).
      const wrap = el('div', 'mask');
      const table = el('div', 'mask-grid');
      const tools = el('div', 'exp-btn-group mask-tools');
      let cells = [];
      let current = '';
      const write = (mask) => {
        current = mask;
        this._push(key, mask);
      };
      const paintCells = () => {
        for (let k = 0; k < cells.length; k++) {
          const on = current.charCodeAt(k) === 49;
          const centre = cells[k].dataset.centre === '1';
          cells[k].style.background = centre
            ? 'rgb(60,66,78)'
            : on
              ? 'rgb(78,201,176)'
              : 'rgb(30,36,46)';
        }
      };
      const rebuild = (side) => {
        table.textContent = '';
        table.style.gridTemplateColumns = 'repeat(' + side + ', 14px)';
        cells = [];
        const centre = (side * side - 1) / 2;
        for (let k = 0; k < side * side; k++) {
          const cell = el('button', 'mask-cell');
          cell.type = 'button';
          cell.style.width = '14px';
          cell.style.height = '14px';
          cell.style.padding = '0';
          cell.style.border = '0';
          cell.style.borderRadius = '2px';
          cell.style.cursor = k === centre ? 'default' : 'pointer';
          if (k === centre) {
            cell.dataset.centre = '1';
            cell.disabled = true;
            cell.title = 'centre cell (never its own neighbour)';
          } else {
            const index = k;
            cell.addEventListener('click', () => {
              const arr = current.split('');
              arr[index] = arr[index] === '1' ? '0' : '1';
              write(arr.join(''));
            });
          }
          cells.push(cell);
          table.appendChild(cell);
        }
      };
      const allBtn = el('button', 'exp-btn', 'All');
      allBtn.type = 'button';
      allBtn.addEventListener('click', () => {
        const side = Math.round(Math.sqrt(cells.length));
        const c = (side * side - 1) / 2;
        write(Array.from({ length: cells.length }, (_, k) => (k === c ? '0' : '1')).join(''));
      });
      const noneBtn = el('button', 'exp-btn', 'None');
      noneBtn.type = 'button';
      noneBtn.addEventListener('click', () => write('0'.repeat(cells.length)));
      const invertBtn = el('button', 'exp-btn', 'Invert');
      invertBtn.type = 'button';
      invertBtn.addEventListener('click', () => {
        const side = Math.round(Math.sqrt(cells.length));
        const c = (side * side - 1) / 2;
        write(
          current
            .split('')
            .map((b, k) => (k === c ? '0' : b === '1' ? '0' : '1'))
            .join('')
        );
      });
      tools.append(allBtn, noneBtn, invertBtn);
      wrap.append(table, tools);
      field.appendChild(wrap);
      setValue = (v) => {
        const radius = Math.max(1, this.config.get('radius') | 0);
        const side = 2 * radius + 1;
        current = normalizeMask(v, radius);
        if (cells.length !== side * side) rebuild(side);
        paintCells();
      };
    } else if (spec.type === 'palette') {
      // Dither-CA palette: one swatch per expressible colour + hex list + presets.
      const wrap = el('div', 'palette');
      const swatches = el('div', 'palette-swatches');
      const text = el('input', 'exp-input pidca-ctl-text');
      text.type = 'text';
      text.id = 'ctl-' + key;
      text.spellcheck = false;
      text.title = 'Comma-separated #rrggbb colours (2–' + MAX_PALETTE + ')';
      const tools = el('div', 'exp-btn-group palette-tools');
      const presetSel = el('select', 'exp-select');
      presetSel.style.flex = '1 1 130px';
      presetSel.style.width = 'auto';
      const prompt = el('option');
      prompt.value = '';
      prompt.textContent = 'Preset palette…';
      presetSel.appendChild(prompt);
      PALETTE_PRESETS.forEach((preset, index) => {
        const option = el('option');
        option.value = String(index);
        option.textContent = preset.name + ' (' + parsePalette(preset.colors).length + ')';
        presetSel.appendChild(option);
      });
      let current = [];
      const write = (list) => this._push(key, list.join(','));
      presetSel.addEventListener('change', () => {
        const preset = PALETTE_PRESETS[Number(presetSel.value)];
        presetSel.value = '';
        if (preset) write(parsePalette(preset.colors));
      });
      const addBtn = el('button', 'exp-btn', '+ colour');
      addBtn.type = 'button';
      addBtn.addEventListener('click', () => {
        if (current.length >= MAX_PALETTE) return;
        const candidates = [
          '#808080',
          '#ff0000',
          '#00ff00',
          '#0000ff',
          '#ffff00',
          '#ff00ff',
          '#00ffff',
        ];
        const fresh =
          candidates.find((c) => !current.includes(c)) ||
          '#' +
            Math.floor(Math.random() * 0xffffff)
              .toString(16)
              .padStart(6, '0');
        write([...current, fresh]);
      });
      const removeBtn = el('button', 'exp-btn', '− last');
      removeBtn.type = 'button';
      removeBtn.addEventListener('click', () => {
        if (current.length > 2) write(current.slice(0, -1));
      });
      const sortBtn = el('button', 'exp-btn', 'Sort by luminance');
      sortBtn.type = 'button';
      sortBtn.addEventListener('click', () => write(sortPaletteByLuminance(current)));
      tools.append(presetSel, addBtn, removeBtn, sortBtn);
      const rebuild = () => {
        swatches.textContent = '';
        current.forEach((hex, k) => {
          const sw = el('input', 'palette-swatch');
          sw.type = 'color';
          sw.value = hex;
          sw.title = 'state ' + k + ' · ' + hex + ' (click to edit)';
          sw.addEventListener('change', () => {
            const next = current.slice();
            next[k] = sw.value;
            write(next);
          });
          swatches.appendChild(sw);
        });
      };
      text.addEventListener('change', () => write(parsePalette(text.value, current)));
      wrap.append(swatches, text, tools);
      field.appendChild(wrap);
      setValue = (v) => {
        current = parsePalette(v);
        const s = current.join(',');
        if (document.activeElement !== text && text.value !== s) text.value = s;
        rebuild();
      };
    } else if (spec.type === 'text') {
      const input = el('input', 'exp-input pidca-ctl-text');
      input.type = 'text';
      input.id = 'ctl-' + key;
      input.spellcheck = false;
      input.addEventListener('input', () => this._push(key, input.value));
      field.appendChild(input);
      setValue = (v) => {
        const s = v == null ? '' : String(v);
        if (input.value !== s) input.value = s;
      };
    } else if (spec.type === 'color') {
      // Native swatch + editable hex, so palettes can be pasted in.
      const swatch = el('input', 'pidca-ctl-color');
      swatch.type = 'color';
      swatch.id = 'ctl-' + key;
      swatch.addEventListener('input', () => this._push(key, swatch.value));
      const hex = el('input', 'exp-input pidca-ctl-num');
      hex.type = 'text';
      hex.spellcheck = false;
      hex.addEventListener('change', () => this._push(key, hex.value));
      field.append(swatch, hex);
      setValue = (v) => {
        const s = String(v || '#000000');
        if (swatch.value !== s) swatch.value = s;
        if (document.activeElement !== hex && hex.value !== s) hex.value = s;
      };
    } else if (spec.type === 'textarea') {
      // Multi-line text (newlines are part of the value and are shared/embedded).
      const area = el('textarea', 'pidca-textarea');
      area.id = 'ctl-' + key;
      area.rows = spec.rows || 3;
      area.spellcheck = false;
      area.addEventListener('input', () => this._push(key, area.value));
      field.appendChild(area);
      setValue = (v) => {
        const s = v == null ? '' : String(v);
        if (area.value !== s) area.value = s;
      };
    } else {
      const range = el('input', 'pidca-ctl-range');
      range.type = 'range';
      range.id = 'ctl-' + key;
      range.min = spec.min;
      range.max = spec.max;
      range.step = spec.step || 1;
      if (spec.default !== undefined) range.dataset.default = String(spec.default);

      const number = el('input', 'exp-input pidca-ctl-num');
      number.type = 'number';
      number.min = spec.min;
      number.max = spec.max;
      number.step = spec.step || 1;

      range.addEventListener('input', () => {
        number.value = range.value;
        this._push(key, Number(range.value));
      });
      number.addEventListener('change', () => {
        range.value = number.value;
        this._push(key, Number(number.value));
      });

      field.append(range, number);
      setValue = (v) => {
        range.value = v;
        number.value = v;
      };
    }

    if (!isBool) row.appendChild(field);

    this.controls.set(key, { row, setValue, spec });
    return row;
  }

  _push(key, value) {
    if (this._applying || value === undefined) return;
    if (key === 'cellSize') {
      this._autoFitCanvas = false;
      this.renderer.setDisplayWidth(null);
    }
    this.config.set(key, value);
    if ((key === 'gridWidth' || key === 'gridHeight') && this._autoFitCanvas) {
      this.fitCanvasToSpace();
    }
    this._showErrors(this.config.errors);
  }

  _showErrors(errors) {
    if (!this.errorBox) return;
    this.errorBox.textContent = errors && errors.length ? errors.join(' · ') : '';
  }

  syncFromConfig() {
    const cfg = this.config.all();
    if (this._statusMode !== cfg.mode) this._buildStatus(cfg.mode);
    // Chrome around the canvas follows the configured background colour.
    const wrap = this.canvas.parentElement;
    if (wrap) wrap.style.background = cfg.colorBackground;
    this._applying = true;
    for (const [key, control] of this.controls) {
      control.setValue(cfg[key]);
      control.row.hidden =
        typeof control.spec.visible === 'function' ? !control.spec.visible(cfg) : false;
    }
    this._applying = false;
    for (const [group, section] of this.sections) {
      section.hidden = !this._groupVisible(group, cfg);
    }
    if (this._targetToolsRow) {
      this._targetToolsRow.hidden = !(cfg.mode === 'pid' && cfg.paintLayer === 'target');
    }
    if (this._toggleTargetOverlayBtn) {
      this._toggleTargetOverlayBtn.textContent =
        cfg.overlay === 'target' ? 'Hide T overlay' : 'Show T overlay';
    }
    if (this._textToolsRow) {
      this._textToolsRow.hidden = !(cfg.mode === 'pid' && cfg.targetMode === 'text');
    }
    if (this._textOverlayBtn) {
      this._textOverlayBtn.textContent =
        cfg.overlay === 'target' ? 'Hide T overlay' : 'Show T overlay';
    }
    if (this._textInfo) {
      const m = this.sim.textFieldMetrics;
      this._textInfo.textContent =
        cfg.targetMode === 'text' && m
          ? m.fontSize +
            'px · ' +
            m.width +
            '×' +
            m.height +
            ' cells (' +
            m.widthPercent.toFixed(0) +
            '% × ' +
            m.heightPercent.toFixed(0) +
            '%)'
          : '';
    }
    if (this._ditherInfo) {
      this._ditherInfo.textContent = cfg.mode === 'dither' ? this.sim.ditherImageInfo || '' : '';
    }
    if (this._ditherOverlayBtn) {
      this._ditherOverlayBtn.textContent = cfg.overlay === 'target' ? 'Hide target' : 'Show target';
    }
    this._refreshEmbedSnippet();
    this._renderLegend();
    this.updateStatus();
  }
  /** Whole-group visibility: the two domains share the panel (§6.1). */
  _groupVisible(group, cfg) {
    if (group === 'Membrane (bioelectrical)') {
      return cfg.mode === 'membrane-only' || cfg.mode === 'pid-homeostat';
    }
    if (group === 'Dither (colour target)') return cfg.mode === 'dither';
    if (cfg.mode === 'pid') return true;
    if (group === 'Target' || group === 'State expression') return false;
    if (group === 'PID gains') return cfg.mode === 'pid-homeostat' || cfg.mode === 'dither';
    return true;
  }

  _renderLegend() {
    const cfg = this.config.all();
    const root = this.legendRoot;
    if (!root) return;
    root.textContent = '';

    const theme = themeFromConfig(cfg);
    const rgb = rgbCss;

    if (cfg.mode === 'dither') {
      // Every palette entry is one expressible state.
      parsePalette(cfg.ditherPalette).forEach((hex, k) => {
        const item = el('div', 'legend-item');
        const swatch = el('span', 'swatch');
        swatch.style.background = hex;
        item.append(swatch, el('span', null, 'state ' + k + ' · ' + hex));
        root.appendChild(item);
      });
    } else if (cfg.mode !== 'pid') {
      const names = ['polarized (gate closed)', 'firing (gate open)', 'refractory'];
      for (let s = 0; s < 3; s++) {
        const item = el('div', 'legend-item');
        const swatch = el('span', 'swatch');
        swatch.style.background = rgb(theme.membrane[s]);
        item.append(swatch, el('span', null, names[s]));
        root.appendChild(item);
      }
    } else {
      const min = Math.min(0, cfg.stateMin | 0);
      const max = Math.max(min, cfg.stateMax | 0);
      const palette = buildStatePalette(min, max, theme);
      const count = max - min + 1;
      const semantic = cfg.expression === 'semantic' && min === 0 && max >= 2;
      const nameOf = (s) => {
        if (min === 0 && max === 1) return s === 0 ? 'inactive' : 'active';
        if (semantic) {
          return (
            ['inactive', 'integral-dominant (stabilising)', 'P/D-dominant (driving)'][s] ||
            'state ' + s
          );
        }
        if (s === 0) return 'state 0 (neutral)';
        return 'state ' + (s > 0 ? '+' + s : String(s));
      };

      if (count <= 9) {
        for (let s = min; s <= max; s++) {
          const item = el('div', 'legend-item');
          const swatch = el('span', 'swatch');
          swatch.style.background = rgb(palette[s - min]);
          item.append(swatch, el('span', null, nameOf(s)));
          root.appendChild(item);
        }
      } else {
        // Wide signed ranges: show the ramp rather than one row per level.
        const item = el('div', 'legend-item');
        const ramp = el('span', 'swatch-ramp');
        ramp.style.display = 'inline-flex';
        for (let s = min; s <= max; s++) {
          const cell = el('span');
          cell.style.width = '8px';
          cell.style.height = '12px';
          cell.style.background = rgb(palette[s - min]);
          ramp.appendChild(cell);
        }
        item.append(ramp, el('span', null, 'states ' + min + ' … 0 … +' + max));
        root.appendChild(item);
      }
    }

    if (cfg.overlay !== 'none') {
      const item = el('div', 'legend-item');
      const ditherImage = cfg.mode === 'dither' && cfg.overlay === 'target';
      const label = ditherImage
        ? 'overlay: colour target T(c) — what each neighbourhood is trying to average to'
        : cfg.overlay === 'voltage'
          ? 'overlay: V (' + cfg.vMin + ' → ' + cfg.vRest + ' → ' + cfg.vMax + ')'
          : cfg.overlay === 'target'
            ? 'overlay: T(c) relative to ' +
              cfg.target +
              ' (blue below, red above), ±' +
              cfg.overlayScale
            : 'overlay: ' + cfg.overlay + ' (blue −, red +), ±' + cfg.overlayScale;
      const ramp = el('span', 'swatch ramp');
      ramp.style.background = ditherImage
        ? 'linear-gradient(90deg,' + cfg.ditherColorA + ',' + cfg.ditherColorB + ')'
        : 'linear-gradient(90deg,' +
          rgb(theme.overlayCold) +
          ',' +
          rgb(theme.overlayMid) +
          ',' +
          rgb(theme.overlayWarm) +
          ')';
      item.append(ramp, el('span', null, label));
      root.appendChild(item);
    }
  }

  // -------------------------------------------------------------- painting
  _bindPainting() {
    let painting = false;
    let paintValue = 1;
    let fillStart = null;
    // target-field drawing state
    let targetLayer = false;
    let dragStart = null;
    let lastCell = null;

    const cellOf = (event) => this.renderer.cellFromEvent(event, this.sim.grid);
    const paintBrush = (cx, cy, value) => {
      const cfg = this.config.all();
      const size = Math.max(1, cfg.brushSize | 0);
      const half = (size - 1) / 2;
      const grid = this.sim.grid;
      const x0 = Math.round(cx - half);
      const y0 = Math.round(cy - half);
      for (let dy = 0; dy < size; dy++) {
        for (let dx = 0; dx < size; dx++) {
          const x = x0 + dx;
          const y = y0 + dy;
          if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) continue;
          this._paint(x, y, value);
        }
      }
    };
    const applyFill = (a, b, value) => {
      const cfg = this.config.all();
      const grid = this.sim.grid;
      const x0 = Math.max(0, Math.min(a.x, b.x));
      const x1 = Math.min(grid.width - 1, Math.max(a.x, b.x));
      const y0 = Math.max(0, Math.min(a.y, b.y));
      const y1 = Math.min(grid.height - 1, Math.max(a.y, b.y));
      const density = Math.max(0, Math.min(1, cfg.fillDensity / 100));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          let paint;
          switch (cfg.fillPattern) {
            case 'stripesH':
              paint = (y - y0) % 2 === 0;
              break;
            case 'stripesV':
              paint = (x - x0) % 2 === 0;
              break;
            case 'checker':
              paint = (x - x0 + (y - y0)) % 2 === 0;
              break;
            case 'random':
            default:
              paint = Math.random() < density;
              break;
          }
          if (paint) this._paint(x, y, value);
          else if (cfg.fillPattern !== 'random') this._paint(x, y, 0);
        }
      }
    };

    this.canvas.addEventListener('pointerdown', (event) => {
      const cell = cellOf(event);
      if (!cell) return;
      const cfg = this.config.all();
      const erase = event.button === 2 || event.shiftKey;
      // ---- painted target field T(c): freehand / line / rect / text ------
      targetLayer = cfg.mode === 'pid' && cfg.paintLayer === 'target';
      if (targetLayer) {
        paintValue = erase ? cfg.target : cfg.targetPaintValue;
        painting = true;
        dragStart = cell;
        lastCell = cell;
        try {
          this.canvas.setPointerCapture(event.pointerId);
        } catch (err) {
          /* ignore */
        }
        if (cfg.targetTool === 'text') {
          this.sim.stampTargetText(
            cell.x,
            cell.y,
            cfg.targetText,
            cfg.targetFontSize,
            paintValue,
            cfg.targetTextBold
          );
          painting = false;
          dragStart = null;
        } else if (cfg.targetTool === 'brush') {
          this.sim.paintTargetBrush(cell.x, cell.y, paintValue, cfg.targetBrushSize);
        }
        // 'line' / 'rect' are committed on pointerup.
        event.preventDefault();
        return;
      }
      if (cfg.mode === 'dither') {
        // brush writes a palette index; shift / right button paints colour 0
        const n = Math.max(1, this.sim.paletteSize | 0);
        paintValue = erase ? 0 : Math.min(n - 1, Math.max(0, cfg.ditherPaintIndex | 0));
      } else if (cfg.mode !== 'pid') {
        paintValue = erase ? 0 : 1;
      } else if (event.altKey && cfg.stateMin < 0) {
        // alt paints the negative extreme of the signed range
        paintValue = cfg.stateMin;
      } else {
        const current = this.sim.grid.getState(cell.x, cell.y);
        paintValue = erase ? 0 : current !== 0 ? 0 : cfg.stateMax;
      }
      painting = true;
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch (err) {
        /* ignore */
      }
      if (cfg.paintTool === 'fill') {
        fillStart = cell;
      } else {
        paintBrush(cell.x, cell.y, paintValue);
      }
      event.preventDefault();
    });

    this.canvas.addEventListener('pointermove', (event) => {
      if (!painting) return;
      const cell = cellOf(event);
      if (!cell) return;
      const cfg = this.config.all();
      if (targetLayer) {
        // Interpolate between pointer samples so fast drags stay continuous.
        if (cfg.targetTool === 'brush') {
          const from = lastCell || cell;
          this.sim.paintTargetLine(from.x, from.y, cell.x, cell.y, paintValue, cfg.targetBrushSize);
        }
        lastCell = cell;
        return;
      }
      if (cfg.paintTool !== 'fill') paintBrush(cell.x, cell.y, paintValue);
    });

    const stop = (event) => {
      const cfg = this.config.all();
      if (painting && targetLayer && dragStart) {
        const cell = cellOf(event) || lastCell || dragStart;
        if (cfg.targetTool === 'line') {
          this.sim.paintTargetLine(
            dragStart.x,
            dragStart.y,
            cell.x,
            cell.y,
            paintValue,
            cfg.targetBrushSize
          );
        } else if (cfg.targetTool === 'rect') {
          this.sim.paintTargetRect(dragStart, cell, paintValue);
        }
      } else if (painting && cfg.paintTool === 'fill' && fillStart) {
        const cell = cellOf(event) || fillStart;
        applyFill(fillStart, cell, paintValue);
      }
      painting = false;
      fillStart = null;
      dragStart = null;
      lastCell = null;
      targetLayer = false;
    };
    this.canvas.addEventListener('pointerup', stop);
    this.canvas.addEventListener('pointercancel', stop);
    this.canvas.addEventListener('pointerleave', stop);
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }
  /**
   * Domain-aware paint dispatch. In PID mode this writes discrete states; in
   * membrane mode it writes the stimulus field, the potential, or the clamp
   * (bioelectrical.md §7 "UI additions"). `value === 0` means erase.
   */
  _paint(x, y, value) {
    const cfg = this.config.all();
    if (cfg.mode === 'pid' || cfg.mode === 'dither') {
      this.sim.paintCell(x, y, value);
      return;
    }
    const erase = !value;
    switch (cfg.membraneTool) {
      case 'clamp':
        this.sim.paintClamp(x, y, !erase, cfg.clampVoltage);
        break;
      case 'depolarize':
        this.sim.paintVoltage(
          x,
          y,
          erase
            ? cfg.vRest
            : cfg.polarity === 'hyperpolarizing'
              ? cfg.vThreshold - 1
              : cfg.vThreshold + 1
        );
        break;
      case 'stimulus':
      default:
        this.sim.paintStimulus(x, y, erase ? 0 : cfg.stimulusAmplitude);
        break;
    }
  }

  _bindKeys() {
    window.addEventListener('keydown', (event) => {
      const tag = (event.target && event.target.tagName) || '';
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      switch (event.key) {
        case ' ':
          event.preventDefault();
          this.sim.toggle();
          break;
        case '.':
          this.sim.pause();
          this.sim.step();
          break;
        case 'r':
        case 'R':
          this.sim.reset();
          break;
        case 'c':
        case 'C':
          this.sim.clear();
          break;
        default:
          break;
      }
    });
  }
}
