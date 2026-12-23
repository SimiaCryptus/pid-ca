/**
 * main.js — application entry point (§6.1).
 * Wires config -> simulation -> renderer -> UI and owns the redraw scheduler.
 * Note the separation of loops: simulation.js schedules *steps*, main.js
 * schedules *frames*, so tick rate and refresh rate stay independent (§8).
 */

import { Config, SCHEMA, fromHashString } from './config.js';
import { Simulation } from './simulation.js';
import { Renderer } from './renderer.js';
import { UI } from './ui.js';
import { PRESETS } from './presets.js';
import { createExperimentConfig } from '../../../js/experiment-config.js';

const canvas = document.getElementById('grid-canvas');
const panelRoot = document.getElementById('panel');
const toolbarRoot = document.getElementById('playback');
const statusRoot = document.getElementById('status');
const legendRoot = document.getElementById('legend');

// Seed from legacy #cfg=<json> if present so initial render already matches
// before async experiment-config hydration completes.
const config = new Config(fromHashString(location.hash));
const simulation = new Simulation(config);
const renderer = new Renderer(canvas, config);
const ui = new UI({
  config,
  simulation,
  renderer,
  canvas,
  panelRoot,
  toolbarRoot,
  statusRoot,
  legendRoot,
  presets: PRESETS,
});

// ------------------------------------------------ dynamic config-centric schema
function buildExperimentSchema(pidcaSchema) {
  const out = {};
  for (const [key, spec] of Object.entries(pidcaSchema)) {
    const structural = Boolean(
      spec.structural || key === 'seed' || key === 'initialCondition' || key === 'ditherInit'
    );
    if (spec.type === 'int') {
      out[key] = {
        type: 'int',
        min: spec.min,
        max: spec.max,
        default: spec.default,
        ...(structural ? { structural: true } : {}),
      };
    } else if (spec.type === 'float') {
      out[key] = {
        type: 'float',
        min: spec.min,
        max: spec.max,
        precision: 4,
        default: spec.default,
        ...(structural ? { structural: true } : {}),
      };
    } else if (spec.type === 'bool') {
      out[key] = {
        type: 'bool',
        default: spec.default,
        ...(structural ? { structural: true } : {}),
      };
    } else if (spec.type === 'enum') {
      out[key] = {
        type: 'enum',
        options: spec.options,
        default: spec.default,
        ...(structural ? { structural: true } : {}),
      };
    } else {
      // 'text', 'textarea', 'color', 'mask', 'palette'
      out[key] = {
        type: 'string',
        default: spec.default,
        ...(structural ? { structural: true } : {}),
      };
    }
  }
  return out;
}

function slugifyPreset(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function normalizePresetPatch(rawConfig) {
  const patch = { ...rawConfig };
  if (patch.mode === undefined) patch.mode = 'pid';
  if (patch.stateCardinality !== undefined && patch.stateMax === undefined) {
    patch.stateMin = 0;
    patch.stateMax = Math.max(1, Math.round(patch.stateCardinality) - 1);
    delete patch.stateCardinality;
  }
  return patch;
}

const presetsMap = {};
const presetIds = [];
PRESETS.forEach((preset, index) => {
  const id = index === 0 ? 'default' : slugifyPreset(preset.name);
  presetIds.push(id);
  presetsMap[id] = {
    label: preset.name,
    description: preset.description || '',
    params: normalizePresetPatch(preset.config || {}),
  };
});

// ---------------------------------------------------------------- redraw loop
let dirty = true;
const markDirty = () => {
  dirty = true;
};

let expConfig = null;

simulation.on('step', markDirty);
simulation.on('reset', markDirty);
simulation.on('paint', markDirty);
simulation.on('change', markDirty);
config.subscribe((changed) => {
  markDirty();
  if (!expConfig) return;
  if (changed.length === 1 && changed[0] === 'cellSize' && ui._autoFitCanvas) return;
  expConfig.notifyChange();
});

expConfig = createExperimentConfig({
  slug: 'pid-ca',
  version: 1,
  schema: buildExperimentSchema(SCHEMA),
  presets: presetsMap,
  getState: () => {
    const state = config.toJSON();
    // Omit auto-fitted cellSize and non-custom mask defaults from URL diffs
    if (ui._autoFitCanvas) state.cellSize = SCHEMA.cellSize.default;
    if (state.neighborhood !== 'custom') state.neighborhoodMask = SCHEMA.neighborhoodMask.default;
    return state;
  },
  applyState: (state, { structural, preset, label }) => {
    const hasExplicitCellSize =
      state.cellSize !== undefined && state.cellSize !== SCHEMA.cellSize.default;
    if (hasExplicitCellSize) {
      ui._autoFitCanvas = false;
      renderer.setDisplayWidth(null);
    } else {
      ui._autoFitCanvas = true;
    }
    config.loadJSON(state);
    if (structural || preset || label) {
      simulation.reset();
    }
    if (ui._autoFitCanvas) {
      ui.fitCanvasToSpace();
    }
    markDirty();
  },
  isRunning: () => simulation.running,
  onVisibilityPause: () => simulation.pause(),
  onVisibilityResume: () => simulation.play(),
  onLaunchFlags: ({ autoplay, warmup }) => {
    if (warmup > 0) {
      const steps = Math.min(warmup, 2000);
      for (let i = 0; i < steps; i++) simulation.step();
      markDirty();
    }
    if (autoplay === true) {
      simulation.play();
    } else if (autoplay === false) {
      simulation.pause();
    }
  },
});

ui.setExperimentConfig(expConfig, presetIds);

function frame() {
  if (dirty) {
    renderer.draw(simulation);
    ui.updateStatus();
    dirty = false;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Status/rate readout should keep ticking even between redraws.
setInterval(() => ui.updateStatus(), 500);

// Handy for console experimentation.
window.PIDCA = { config, simulation, renderer, ui, expConfig };
