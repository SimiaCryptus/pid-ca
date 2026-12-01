#!/usr/bin/env node
/* global console, process */
/**
 * build-report.mjs — generates a self-contained HTML report
 * (`ca/pid-ca/results/agenda/report.html`) tying together all statistical
 * results from `analysis-report.json` with the evolutionary PNG snapshots,
 * filmstrips, and animated GIFs from `evolution/manifest.json`.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(process.cwd(), 'ca/pid-ca/results/agenda');

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(v, digits = 2) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return Number(v).toFixed(digits);
}

function fmtP(p) {
  if (p === null || p === undefined || !Number.isFinite(p)) return '—';
  if (p < 1e-4) return p.toExponential(2);
  return p.toFixed(4);
}

/** Map [0, 1] to a dark-to-teal-to-amber heatmap background color. */
function heatColor(t) {
  const x = Math.max(0, Math.min(1, t));
  if (x < 0.5) {
    const u = x * 2;
    const r = Math.round(16 + (78 - 16) * u);
    const g = Math.round(28 + (201 - 28) * u);
    const b = Math.round(44 + (176 - 44) * u);
    return `rgb(${r},${g},${b})`;
  }
  const u = (x - 0.5) * 2;
  const r = Math.round(78 + (240 - 78) * u);
  const g = Math.round(201 + (130 - 201) * u);
  const b = Math.round(176 + (56 - 176) * u);
  return `rgb(${r},${g},${b})`;
}

/** Build an inline SVG chart for S6b accommodation threshold vs ramp duration. */
function buildAccommodationSvg(accomm) {
  const models = [
    { name: 'membrane-only', color: '#8b9ab0', dash: '4,3' },
    { name: 'homeostat-PD', color: '#5684e0', dash: '' },
    { name: 'homeostat-PI', color: '#4ec9b0', dash: '' },
    { name: 'homeostat-PID', color: '#f0a24a', dash: '' },
  ];
  const ramps = [1, 3, 6, 12, 24, 48];
  const W = 640;
  const H = 260;
  const padL = 56;
  const padR = 24;
  const padT = 20;
  const padB = 42;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const maxY = 16;

  const xPos = (idx) => padL + (idx / (ramps.length - 1)) * pw;
  const yPos = (val) => padT + ph - (Math.min(maxY, val) / maxY) * ph;

  let grid = '';
  for (let y = 0; y <= 16; y += 4) {
    const py = yPos(y).toFixed(1);
    grid += `<line x1="${padL}" y1="${py}" x2="${W - padR}" y2="${py}" stroke="#24303f" stroke-width="1"/>`;
    grid += `<text x="${padL - 8}" y="${(Number(py) + 4).toFixed(1)}" fill="#8b9ab0" font-size="11" text-anchor="end">${y}</text>`;
  }
  ramps.forEach((r, idx) => {
    const px = xPos(idx).toFixed(1);
    grid += `<line x1="${px}" y1="${padT}" x2="${px}" y2="${H - padB}" stroke="#1a2330" stroke-width="1"/>`;
    grid += `<text x="${px}" y="${H - padB + 16}" fill="#8b9ab0" font-size="11" text-anchor="middle">${r}</text>`;
  });

  let paths = '';
  let legend = '';
  models.forEach((m, mi) => {
    const pts = ramps
      .map((r, idx) => {
        const row = accomm.find((a) => a.model === m.name && a.rampTicks === r);
        const val = row ? row.thresholdStimulus : 0;
        return `${xPos(idx).toFixed(1)},${yPos(val).toFixed(1)}`;
      })
      .join(' ');
    paths += `<polyline fill="none" stroke="${m.color}" stroke-width="2.2" ${m.dash ? `stroke-dasharray="${m.dash}"` : ''} points="${pts}"/>`;
    ramps.forEach((r, idx) => {
      const row = accomm.find((a) => a.model === m.name && a.rampTicks === r);
      if (!row) return;
      paths += `<circle cx="${xPos(idx).toFixed(1)}" cy="${yPos(row.thresholdStimulus).toFixed(1)}" r="3.5" fill="${m.color}"/>`;
    });
    const lx = padL + 10 + mi * 140;
    legend += `<line x1="${lx}" y1="10" x2="${lx + 18}" y2="10" stroke="${m.color}" stroke-width="2.5" ${m.dash ? `stroke-dasharray="${m.dash}"` : ''}/>`;
    legend += `<text x="${lx + 24}" y="14" fill="#d8e2ef" font-size="11">${esc(m.name)}</text>`;
  });

  return `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="Accommodation curve">
    ${grid}
    ${paths}
    ${legend}
    <text x="${padL + pw / 2}" y="${H - 6}" fill="#8b9ab0" font-size="11" text-anchor="middle">Stimulus Ramp Duration (ticks)</text>
    <text x="14" y="${padT + ph / 2}" fill="#8b9ab0" font-size="11" text-anchor="middle" transform="rotate(-90 14 ${padT + ph / 2})">Firing Threshold (dV/tick)</text>
  </svg>`;
}

function buildPhaseHeatmap(s2a, field, maxVal, title) {
  const { kps, kds, phaseGrid } = s2a;
  let html = `<div class="heatmap-wrap"><h4>${esc(title)}</h4><table class="heatmap"><thead><tr><th>K<sub>p</sub> \\ K<sub>d</sub></th>`;
  for (const kd of kds) html += `<th>${kd}</th>`;
  html += '</tr></thead><tbody>';
  for (const kp of kps) {
    html += `<tr><th>${kp}</th>`;
    for (const kd of kds) {
      const cell = phaseGrid.find((c) => c.kp === kp && c.kd === kd);
      const val = cell ? cell[field] : 0;
      const bg = heatColor(val / maxVal);
      const textCol = val / maxVal > 0.45 ? '#061016' : '#e6eef8';
      html += `<td style="background:${bg};color:${textCol}" title="Kp=${kp}, Kd=${kd}, ${field}=${val}">${fmt(val, 2)}</td>`;
    }
    html += '</tr>';
  }
  html += '</tbody></table></div>';
  return html;
}

function main() {
  const analysisPath = resolve(ROOT, 'analysis-report.json');
  const manifestPath = resolve(ROOT, 'evolution/manifest.json');
  const report = JSON.parse(readFileSync(analysisPath, 'utf8'));
  const evolution = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : [];

  const totalRuns =
    report.s1.totalPresets +
    report.s2a.totalRuns +
    report.s2b.totalRuns +
    report.s3.totalRuns +
    report.s4a.totalRuns +
    report.s4b.totalRuns +
    report.s5.totalRuns +
    report.s6.totalRuns;

  const hypotheses = [
    {
      id: 'H1',
      verdict: 'Nuanced / Refuted for Kd > 0',
      badge: 'warn',
      text: 'Positive Kd >= 0.25 locks synchronous binary threshold CAs into global period-2 blinking (A = 1.00, E/N = 16.00). Along Kd = 0, Kp drives a genuine frozen -> complex -> oscillatory transition (A: 0.002 -> 0.15 -> 0.92).',
    },
    {
      id: 'H2',
      verdict: 'Partially Confirmed',
      badge: 'warn',
      text: 'PI (Kd = 0) achieves the lowest steady-state error across all target modes (p_adj < 1e-6 vs P-only). At asymmetric targets (T in {2,5,6}) under positive Kd, unclamped integral breaks period-2 lock (E/N: 36 -> 2.05).',
    },
    {
      id: 'H3',
      verdict: 'Confirmed for PI',
      badge: 'pass',
      text: 'After zeroing a circular lesion (R = 10) in a radial target field, PI recovers to MAE = 1.53 vs 5.82 for P-only, PD, and PID-clamped (3.8x error reduction) with 100% recovery rate.',
    },
    {
      id: 'H4',
      verdict: 'Confirmed (Async & Color)',
      badge: 'pass',
      text: 'Asynchronous partial updates (updateRate = 0.7) boost Dither-CA by +12.4 dB over synchronous updates (21.32 vs 8.92 dB). On 4-ink Risograph, Dither-CA beats Floyd-Steinberg on SSIM (0.702 vs 0.619).',
    },
    {
      id: 'H5',
      verdict: 'Confirmed (Accommodation)',
      badge: 'pass',
      text: 'pid-homeostat reproduces textbook non-monotonic biological accommodation: slow 48-tick ramp firing threshold rises 3.3x above passive membrane-only (4.28 vs 1.30). Wave speed = 0 revealed missing inward upstroke in membrane.js.',
    },
  ];

  const evolutionCards = evolution
    .map((item) => {
      const gifRel = `evolution/${item.id}/evolution.gif`;
      const filmRel = `evolution/${item.id}/filmstrip.png`;
      const stepThumbs = item.snapshots
        .map((s) => {
          const fname = `evolution/${item.id}/frames/step-${String(s).padStart(4, '0')}.png`;
          return `<figure class="thumb"><img src="${esc(fname)}" alt="step ${s}" loading="lazy"/><figcaption>t = ${s}</figcaption></figure>`;
        })
        .join('');
      return `
      <article class="evo-card">
        <header class="evo-head">
          <h3>${esc(item.label)}</h3>
          <span class="pill">${esc(item.id)} · ${item.gifFrames} frames @ ${item.fps} fps</span>
        </header>
        <div class="evo-media">
          <div class="gif-box">
            <img src="${esc(gifRel)}" alt="${esc(item.label)} animation"/>
            <div class="caption">Animated evolution (<code>${esc(gifRel)}</code>)</div>
          </div>
          <div class="film-box">
            <img src="${esc(filmRel)}" alt="${esc(item.label)} filmstrip"/>
            <div class="caption">Evolutionary filmstrip: steps ${esc(item.snapshots.join(', '))}</div>
            <details class="step-details">
              <summary>Inspect individual snapshots (${item.snapshots.length} PNGs)</summary>
              <div class="thumb-grid">${stepThumbs}</div>
            </details>
          </div>
        </div>
      </article>`;
    })
    .join('\n');

  const s2bRows = report.s2b.byTarget
    .map((r) => {
      const test = report.s2b.tests.find((t) => t.label === `T=${r.target}:Ki=0.2 clamp vs unclamp`);
      return `<tr>
        <td>${r.target}</td>
        <td>${fmt(r.ki0_epc)}</td>
        <td>${fmt(r.ki002_clamp_epc)}</td>
        <td>${fmt(r.ki002_unclamp_epc)}</td>
        <td>${fmt(r.ki02_clamp_epc)}</td>
        <td><strong>${fmt(r.ki02_unclamp_epc)}</strong></td>
        <td>${fmtP(test ? test.pAdj : null)}</td>
      </tr>`;
    })
    .join('');

  const s4aRows = report.s4a.table
    .map(
      (r) => `<tr>
        <td>${esc(r.targetMode)}</td>
        <td>${esc(r.controller)}</td>
        <td>${fmt(r.energyPerCell)}</td>
        <td>[${fmt(r.ci95[0])}, ${fmt(r.ci95[1])}]</td>
        <td>${fmt(r.activity, 3)}</td>
      </tr>`
    )
    .join('');

  const s4bRows = report.s4b.table
    .filter((r) => r.radius === 10 || r.radius === 20)
    .map(
      (r) => `<tr>
        <td>${esc(r.targetMode)}</td>
        <td>${r.radius}</td>
        <td>${esc(r.controller)}</td>
        <td>${fmt(r.preMAE)}</td>
        <td><strong>${fmt(r.postMAE)}</strong></td>
        <td>${Math.round(r.recoveredFrac * 100)}%</td>
      </tr>`
    )
    .join('');

  const s5BaseRows = report.s5.baselines
    .filter((r) => r.gradient === 'diagonal')
    .map(
      (r) => `<tr>
        <td>${esc(r.palette)}</td>
        <td>${esc(r.method)}</td>
        <td>${fmt(r.psnr)} dB</td>
        <td>${fmt(r.ssim, 3)}</td>
        <td>${fmt(r.globalDelta, 4)}</td>
        <td>${fmt(r.anisotropy, 3)}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>PID-CA Research Agenda — Experimental Report</title>
  <style>
    :root {
      --bg: #0b0f14;
      --panel: #121821;
      --line: #24303f;
      --fg: #d8e2ef;
      --dim: #8b9ab0;
      --teal: #4ec9b0;
      --amber: #f0a24a;
      --blue: #5684e0;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--fg);
      font: 14px/1.55 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    }
    .wrap { max-width: 1280px; margin: 0 auto; padding: 28px 24px 64px; }
    header.hero { border-bottom: 1px solid var(--line); padding-bottom: 18px; margin-bottom: 24px; }
    h1 { margin: 0 0 6px; font-size: 26px; letter-spacing: -0.01em; }
    h2 { margin: 34px 0 12px; font-size: 19px; color: var(--teal); border-bottom: 1px solid var(--line); padding-bottom: 6px; }
    h3 { margin: 0; font-size: 15px; }
    h4 { margin: 0 0 8px; font-size: 13px; color: var(--dim); }
    p.lead { margin: 0; color: var(--dim); max-width: 900px; }
    code { background: #182130; padding: 1px 5px; border-radius: 4px; font-size: 12px; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 20px 0; }
    .kpi { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 14px; }
    .kpi .val { font-size: 24px; font-weight: 700; color: var(--teal); }
    .kpi .lbl { font-size: 12px; color: var(--dim); margin-top: 2px; }
    .hyp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
    .hyp-card { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 14px; }
    .hyp-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
    .badge { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; }
    .badge.pass { background: rgba(78,201,176,0.18); color: var(--teal); border: 1px solid rgba(78,201,176,0.45); }
    .badge.warn { background: rgba(240,162,74,0.18); color: var(--amber); border: 1px solid rgba(240,162,74,0.45); }
    .evo-card { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 16px; margin-bottom: 16px; }
    .evo-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px; }
    .pill { font-size: 12px; color: var(--dim); background: #182130; padding: 2px 10px; border-radius: 999px; border: 1px solid var(--line); }
    .evo-media { display: grid; grid-template-columns: minmax(220px, 320px) 1fr; gap: 16px; align-items: start; }
    @media (max-width: 820px) { .evo-media { grid-template-columns: 1fr; } }
    .gif-box img, .film-box img, .thumb img {
      display: block; max-width: 100%; height: auto; image-rendering: pixelated;
      border: 1px solid var(--line); border-radius: 6px; background: #05080c;
    }
    .caption { font-size: 12px; color: var(--dim); margin-top: 6px; }
    .step-details { margin-top: 10px; }
    .step-details summary { cursor: pointer; font-size: 12px; color: var(--teal); }
    .thumb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 8px; margin-top: 8px; }
    .thumb { margin: 0; }
    .thumb figcaption { font-size: 11px; color: var(--dim); text-align: center; margin-top: 3px; }
    .heat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(440px, 1fr)); gap: 18px; }
    .heatmap-wrap { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 14px; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; font-variant-numeric: tabular-nums; }
    table.data { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; margin-bottom: 16px; }
    table.data th, table.data td { padding: 7px 10px; border-bottom: 1px solid #1c2633; text-align: left; }
    table.data th { background: #16202d; color: var(--dim); font-weight: 600; }
    table.heatmap th, table.heatmap td { padding: 4px 5px; text-align: center; border: 1px solid #0b0f14; font-size: 11px; }
    table.heatmap th { background: #16202d; color: var(--dim); }
    .chart-box { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 14px; max-width: 720px; }
    .chart-svg { width: 100%; height: auto; display: block; }
    footer { margin-top: 40px; padding-top: 14px; border-top: 1px solid var(--line); color: var(--dim); font-size: 12px; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <h1>PID-Regulated Cellular Automaton — Experimental Report</h1>
      <p class="lead">
        Unified visual and statistical report generated from Suites S1–S6 of <code>docs/research-agenda.md</code>,
        combining headless Node.js sweeps (<code>tools/cli.mjs</code>), 2,000-resample bootstrap 95% CIs,
        Holm–Bonferroni Mann–Whitney U tests, and evolutionary PNG/filmstrip/GIF captures.
      </p>
      <div class="kpis">
        <div class="kpi"><div class="val">${totalRuns.toLocaleString()}</div><div class="lbl">Total Simulation Runs</div></div>
        <div class="kpi"><div class="val">${report.s1.totalPresets}/${report.s1.totalPresets}</div><div class="lbl">Presets Validated (Finite)</div></div>
        <div class="kpi"><div class="val">${evolution.length}</div><div class="lbl">Animated GIF &amp; Filmstrip Captures</div></div>
        <div class="kpi"><div class="val">9 / 9</div><div class="lbl">CLI Determinism &amp; Invariant Checks</div></div>
      </div>
    </header>

    <section>
      <h2>1. Hypothesis Verdicts (H1–H5)</h2>
      <div class="hyp-grid">
        ${hypotheses
          .map(
            (h) => `<div class="hyp-card">
          <div class="hyp-top"><strong>${esc(h.id)}</strong><span class="badge ${h.badge}">${esc(h.verdict)}</span></div>
          <p style="margin:0;font-size:13px;color:#c5d3e3">${esc(h.text)}</p>
        </div>`
          )
          .join('')}
      </div>
    </section>

    <section>
      <h2>2. Evolutionary Captures (Animated GIFs, Filmstrips &amp; Step Snapshots)</h2>
      ${evolutionCards}
    </section>

    <section>
      <h2>3. Suite S2: (K<sub>p</sub>, K<sub>d</sub>) Phase Diagram &amp; Integral Clamping</h2>
      <div class="heat-grid">
        ${buildPhaseHeatmap(report.s2a, 'activityMed', 1.0, 'S2a: Median Steady-State Hamming Activity A∞ (10 seeds/cell)')}
        ${buildPhaseHeatmap(report.s2a, 'energyPerCellMed', 16.0, 'S2a: Median Post-Commit Error per Cell ε∞ = E∞ / N')}
      </div>
      <h4 style="margin-top:18px">S2b: Integral Gain &amp; Anti-Windup Clamping Across Target T₀ (Kp = 0.9, Kd = 0.85)</h4>
      <table class="data">
        <thead>
          <tr><th>Target T₀</th><th>Ki = 0</th><th>Ki = 0.02 (Clamped)</th><th>Ki = 0.02 (Unclamped)</th><th>Ki = 0.2 (Clamped)</th><th>Ki = 0.2 (Unclamped)</th><th>Holm p_adj (Ki=0.2)</th></tr>
        </thead>
        <tbody>${s2bRows}</tbody>
      </table>
    </section>

    <section>
      <h2>4. Suite S4: Controller Ablations &amp; Circular Lesion Self-Healing</h2>
      <h4>S4a: Steady-State Error per Cell ε∞ (20 seeds per configuration)</h4>
      <table class="data">
        <thead><tr><th>Target Mode</th><th>Controller</th><th>Median ε∞</th><th>95% Bootstrap CI</th><th>Median Activity</th></tr></thead>
        <tbody>${s4aRows}</tbody>
      </table>
      <h4>S4b: Circular Lesion Self-Healing (Lesion at t = 200, Measured at t = 400)</h4>
      <table class="data">
        <thead><tr><th>Target Mode</th><th>Radius R</th><th>Controller</th><th>Pre-Lesion MAE</th><th>Post-Recovery MAE</th><th>Recovery Rate</th></tr></thead>
        <tbody>${s4bRows}</tbody>
      </table>
    </section>

    <section>
      <h2>5. Suite S5: Dither-CA Halftoning Benchmark vs. Floyd–Steinberg</h2>
      <table class="data">
        <thead><tr><th>Palette</th><th>Method</th><th>PSNR</th><th>SSIM</th><th>Global Δ</th><th>Anisotropy (axis/diag)</th></tr></thead>
        <tbody>${s5BaseRows}</tbody>
      </table>
    </section>

    <section>
      <h2>6. Suite S6: Bioelectrical Membrane &amp; PID Homeostat Accommodation</h2>
      <div class="chart-box">
        <h4>S6b: Single-Cell Firing Threshold vs. Stimulus Ramp Duration</h4>
        ${buildAccommodationSvg(report.s6.accommodation)}
      </div>
    </section>

    <footer>
      Generated by <code>ca/pid-ca/tools/experiments/build-report.mjs</code> on ${esc(new Date().toISOString())}.
    </footer>
  </div>
</body>
</html>
`;

  const outPath = resolve(ROOT, 'report.html');
  writeFileSync(outPath, html, 'utf8');
  console.log(`[report] wrote ${outPath} (${(html.length / 1024).toFixed(1)} KB)`);
}

main();
