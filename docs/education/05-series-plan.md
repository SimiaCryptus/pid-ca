# Educational Video & Walkthrough Series Plan: PID-Regulated Cellular Automaton

> **What this plan covers:** The 5-episode narrated video and HTML screenshot walkthrough curriculum for `pid-ca`, mapping every concept in [01-background.md](./01-background.md), every confirmed phenomenon in [03-phenomena-catalog.md](./03-phenomena-catalog.md), and every hands-on lab in [04-ui-experiments.md](./04-ui-experiments.md) directly to the automated Playwright suite in `ca/pid-ca/e2e/demos/` and rendered outputs in `ca/pid-ca/demo/series/`.

---

## 1. Series Overview & Learning Arc

- **Target Audience:** Curious learners, students, and developers interested in cellular automata, control theory, morphogenesis, excitable media, and creative coding.
- **Episode Count:** 5 episodes (~60–95 seconds each; **~6 minutes total runtime**).
- **Narrative Arc:** Start with the core per-cell PID feedback loop and damping/frustration regimes (**Episode 1**), generalize the target $T$ across space to sculpt living shapes, text, and self-healing scars (**Episode 2**), generalize the state space and neighborhood wiring (**Episode 3**), swap the controller into an excitable bioelectrical membrane with adaptive homeostasis (**Episode 4**), and conclude with 3-channel RGB Dither-CA halftoning and sharing/embedding (**Episode 5**).

### Episode Overview Table

| Episode Slug & Title | Learning Objective | Phenomena Covered | Confirmed Parameter Settings (`seed = 1234`) | Linked Reader Lab | Rendered Duration |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`01-pid-damping-regimes`** — PID-CA Overview & Damping Regimes | Understand the per-cell PID loop, live status metrics, damping contrasts, and I-field frustration vortices. | **P1, P2, P3** | Unlocked baseline (`T=3.5, Kp=0.8, Ki=0.12, Kd=0.35`); Under-damped (`T=3.6, Kp=2.2, Ki=0.14, Kd=0.05`); Critically-damped (`T=3.5, Kp=0.65, Ki=0.12, Kd=0.75`); `Frustration vortices (I-field)` | Labs 1, 2 & 3 | `76.8 s` |
| **`02-morphogenesis-and-targets`** — Programmable Morphogenesis & Target Fields | See how spatially varying $T(c)$ sculpts radial structures, live-editable text, and self-healing scars. | **P4** | `Programmable morphogenesis (radial T)`; `Text target field (auto-fit, multi-line)` (`PID\nCA` $\to$ `MATH`); `Self-healing texture` (`T=3.5, Kp=0.55, Ki=0.18, Kd=0.25, brushSize=9`) | Lab 4 | `61.4 s` |
| **`03-custom-topologies-and-signed-states`** — Expression Regimes, Custom Topologies & Signed States | Explore semantic term-dominance coloring, non-local knight-move link tables, and 13-level signed fields. | **P3, P5** | `Semantic regulatory modes (3-state)` (`T=3.5, Ki=0.22, Kd=0.35`); `Custom link table — knight moves`; `Signed level field (−6 … +6)` | Labs 3 & 5 | `58.5 s` |
| **`04-bioelectrical-membrane`** — Bioelectrical Membrane & Excitable Waves | Contrast excitable spiking/refractoriness, interactive stimulus pulses, pacemaker target rings, and PID-homeostat adaptation. | **P6** | Active excitable sheet (`vRest=-52, vClose=-75, resetPeriod=14, noise=1.2`); Stimulus pulses (`+35 dV`); Pacemaker train (`kCoupling=0.11, clamp=-100`); `pid-homeostat` (`vTarget=-52, Ki=0.008, noise=1.0`) | Lab 6 | `68.6 s` |
| **`05-dither-ca-and-sharing`** — Dither-CA, Colour Palettes & Embedding | See 3-channel RGB PID halftoning across Game Boy and PICO-8 palettes, plus JSON export and zero-build widget embedding. | **P7** | `Dither-CA — Game Boy sunrise (radial)` (`updateRate=0.7`); `Show target` overlay; `Dither-CA — PICO-8 rainbow, radius 2` (`updateRate=0.5`); `Embed widget` & `Export JSON` | Lab 7 | `94.7 s` |

---

## 2. Technical Harness Plan

All five episodes run on the canonical `playwright-demo-series` stack already scaffolded in `ca/pid-ca/e2e/`:

- **Local Ephemeral Static Server (`e2e/fixtures/demoHarness.ts`):** `startStaticAppServer()` serves `ca/pid-ca/` on `http://127.0.0.1:0` (ephemeral port, `Cache-Control: no-store`), avoiding port collisions and file-origin ES-module blocks.
- **Deterministic Seeding & Step Milestones:** `pid-ca` uses a deterministic Mulberry32 PRNG seeded by `config.seed` (`1234` by default). `applyDemoPatch()` sets confirmed non-blank parameters and playback speed (`stepsPerSecond: 60–100`, `maxStepsPerFrame: 10–16`), while `captureEvolution()` waits for exact simulation step counts (`window.PIDCA.simulation.stats.step >= minSteps`) before taking clean screenshots—ensuring identical frames in both fast (`DEMO_VIDEO=0`) and recorded (`DEMO_VIDEO=1`) modes.
- **Narration & Composition (`e2e/narrator.ts`, `e2e/demoReport.ts`, `e2e/buildSeriesIndex.ts`):** Prerenders all `NARRATION` strings in `beforeAll`, records `1440×1000` Chromium video, muxes AAC narration audio + `.srt` + `.vtt` subtitles into `video.mp4`, writes per-episode illustrated HTML walkthroughs, and generates the multi-episode hub `demo/series/index.html`.

---

## 3. Episode-by-Episode Storyboards

### Episode 1: PID-CA Overview & Damping Regimes

- **Spec File:** `e2e/demos/01-pid-damping-regimes.spec.ts`
- **Intro Splash:** Badge `Episode 1` · Title `PID-CA Overview & Damping Regimes` · Pills `['PID Feedback', 'Damping Regimes', 'I-Field Overlay']`

| Beat | Delivery | Narration Summary | Exact UI Action & Settle | Screenshot Captures |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `say()` | Introduce per-cell PID feedback loop regulating neighbor count toward a target. | Open app, apply unlocked baseline (`T=3.5, Kp=0.8, Ki=0.12, Kd=0.35`). | `01-initial-workspace` |
| 2 | `speakDuring()` | Press Play; highlight status bar tracking step, active %, mean \|e\|, and mean I as domains erupt. | Click `Play`; wait for steps `130`, `185`, `250`. | `02a-default-early`, `02b-default-mid`, `02c-default-late` |
| 3 | `speakDuring()` | Load `Under-damped ripples`: high $K_p = 2.2$, low $K_d = 0.05$ sprouts breathing wavefronts. | Load preset + patch (`T=3.6, Kp=2.2, Ki=0.14, Kd=0.05`); steps `25`, `120`, `220`. | `03a-underdamped-early`, `03b-underdamped-mid`, `03c-underdamped-late` |
| 4 | `speakDuring()` | Load `Critically-damped blobs`: balanced drive vs. derivative braking forms smooth clusters. | Load preset + patch (`T=3.5, Kp=0.65, Ki=0.12, Kd=0.75`); steps `20`, `100`, `200`. | `04a-critical-early`, `04b-critical-mid`, `04c-critical-late` |
| 5 | `speakDuring()` | Load `Frustration vortices (I-field)`: strong $K_i = 0.18$ and I-field overlay expose blue/amber vortex labyrinths. | Load preset; steps `45`, `95`, `180`. | `05a-frustration-early`, `05b-frustration-mid`, `05c-frustration-late` |
| 6 | `say()` | Closing recap of tuning $K_p, K_i, K_d$ across regimes. | Outro splash. | — |

- **Reader Callout:** Try [Experiment 1](./04-ui-experiments.md#experiment-1-mapping-the-pi-damping-progression), [Experiment 2](./04-ui-experiments.md#experiment-2-breaking-the-synchronous-derivative-lock), and [Experiment 3](./04-ui-experiments.md#experiment-3-exposing-hidden-frustration-in-the-i-field).

---

### Episode 2: Programmable Morphogenesis & Target Fields

- **Spec File:** `e2e/demos/02-morphogenesis-and-targets.spec.ts`
- **Intro Splash:** Badge `Episode 2` · Title `Programmable Morphogenesis & Target Fields` · Pills `['Radial T(c)', 'Text Field', 'Self-Healing Paint']`

| Beat | Delivery | Narration Summary | Exact UI Action & Settle | Screenshot Captures |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `say()` | Explain how spatially varying $T(c)$ sculpts living patterns. | Open app. | — |
| 2 | `speakDuring()` | `Programmable morphogenesis (radial T)`: dense core and sparse rim blossom outward. | Load preset; steps `80`, `160`, `260`. | `01a-radial-early`, `01b-radial-mid`, `01c-radial-late` |
| 3 | `speakDuring()` | `Text target field`: random noise self-organizes into `PID CA`. | Load preset; steps `10`, `50`, `120`. | `02a-text-pidca-early`, `02b-text-pidca-mid`, `02c-text-pidca-late` |
| 4 | `speakDuring()` | Edit text box live to `MATH` and click `Re-render text`; watch letters morph in place. | Expand `Target`, type `MATH` into `#ctl-textFieldText`, click `Re-render text`; `+15`, `+55`, `+120` steps. | `03a-text-math-early`, `03b-text-math-mid`, `03c-text-math-late` |
| 5 | `speakDuring()` | Load `Self-healing texture`, pause, shift-drag an X scar, resume and watch repair. | Load preset + patch (`T=3.5, Ki=0.18, brushSize=9`), wait step `120`, pause, two shift-drags, resume `+45`, `+140` steps. | `04a-self-healing-intact`, `04b-self-healing-damaged`, `04c-self-healing-mid`, `04d-self-healing-repaired` |
| 6 | `say()` | Closing recap on programmable, self-repairing media. | Outro splash. | — |

- **Reader Callout:** Try [Experiment 4](./04-ui-experiments.md#experiment-4-programmable-morphogenesis--self-healing-scars).

---

### Episode 3: Expression Regimes, Custom Topologies & Signed States

- **Spec File:** `e2e/demos/03-custom-topologies-and-signed-states.spec.ts`
- **Intro Splash:** Badge `Episode 3` · Title `Expression Regimes, Custom Topologies & Signed States` · Pills `['Semantic 3-State', 'Custom Link Mask', 'Signed Levels ±6']`

| Beat | Delivery | Narration Summary | Exact UI Action & Settle | Screenshot Captures |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `say()` | Introduce pluggable expression strategies, custom link masks, and signed states. | Open app. | — |
| 2 | `speakDuring()` | `Semantic regulatory modes (3-state)`: amber P/D drive hands off to teal integral labyrinths. | Load preset + patch (`T=3.5, Ki=0.22, Kd=0.35`); steps `20`, `60`, `160`. | `01a-semantic-early`, `01b-semantic-mid`, `01c-semantic-late` |
| 3 | `speakDuring()` | `Custom link table — knight moves`: inspect the 5×5 bit mask and interleaved sub-lattices. | Load preset, expand `Grid & topology` (verify 25 `.mask-cell` elements); steps `20`, `130`, `280`. | `02a-knight-early`, `02b-knight-mid`, `02c-knight-late` |
| 4 | `speakDuring()` | `Signed level field (−6 … +6)`: 13-tone signed neighbor sum with `u` overlay. | Load preset; steps `12`, `70`, `200`. | `03a-signed-early`, `03b-signed-mid`, `03c-signed-late` |
| 5 | `say()` | Closing recap on exploring a whole family of feedback automata. | Outro splash. | — |

- **Reader Callout:** Try [Experiment 5](./04-ui-experiments.md#experiment-5-chess-knight-topologies--signed-multi-level-fields).

---

### Episode 4: Bioelectrical Membrane & Excitable Waves

- **Spec File:** `e2e/demos/04-bioelectrical-membrane.spec.ts`
- **Intro Splash:** Badge `Episode 4` · Title `Bioelectrical Membrane & Excitable Waves` · Pills `['Excitable Waves', 'Pacemaker Rings', 'PID Homeostat']`

| Beat | Delivery | Narration Summary | Exact UI Action & Settle | Screenshot Captures |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `say()` | Introduce the bioelectrical membrane domain: thresholds, hysteresis gates, refractoriness. | Open app. | — |
| 2 | `speakDuring()` | Active excitable sheet: white firing fronts and crimson refractory wakes churn across the torus. | Load `Membrane — spiral waves / reentry` + active patch (`vRest=-52, noise=1.2`); steps `12`, `65`, `130`. | `01a-excitable-early`, `01b-excitable-mid`, `01c-excitable-late` |
| 3 | `speakDuring()` | Enable voltage overlay and click canvas to inject two depolarizing stimulus pulses. | Enable `overlay=voltage`, click `(0.30, 0.35)` and `(0.72, 0.65)`, wait `+45` steps. | `02a-stimulus-pulse-1`, `02b-stimulus-pulse-2`, `02c-stimulus-evolved` |
| 4 | `speakDuring()` | `Membrane — pacemaker train`: clamped center radiates periodic concentric target rings. | Load preset + active patch (`vRest=-52, kCoupling=0.11, clamp=-100`); steps `105`, `132`, `142`. | `03a-pacemaker-early`, `03b-pacemaker-mid`, `03c-pacemaker-late` |
| 5 | `speakDuring()` | `Membrane — PID homeostat`: PID replaces passive leak, driving adaptive multi-ring voltage clusters. | Load preset + active patch (`vTarget=-52, Ki=0.008, noise=1.0`); steps `45`, `90`, `175`. | `04a-homeostat-early`, `04b-homeostat-mid`, `04c-homeostat-late` |
| 6 | `say()` | Closing recap comparing membrane-only and PID-homeostat dynamics. | Outro splash. | — |

- **Reader Callout:** Try [Experiment 6](./04-ui-experiments.md#experiment-6-excitable-membranes--adaptive-pid-homeostasis).

---

### Episode 5: Dither-CA, Colour Palettes & Embedding

- **Spec File:** `e2e/demos/05-dither-ca-and-sharing.spec.ts`
- **Intro Splash:** Badge `Episode 5` · Title `Dither-CA, Colour Palettes & Embedding` · Pills `['Game Boy Dither', 'PICO-8 Radius 2', 'Embed Widget']`

| Beat | Delivery | Narration Summary | Exact UI Action & Settle | Screenshot Captures |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `say()` | Introduce Dither-CA: palette colors as states steering neighborhood mean color toward a target picture. | Open app. | — |
| 2 | `speakDuring()` | `Dither-CA — Game Boy sunrise (radial)`: 4-green palette refines posterized rings into crisp geometric dither. | Load preset (`updateRate=0.7`); steps `5`, `40`, `140`. | `01a-dither-gameboy-early`, `01b-dither-gameboy-mid`, `01c-dither-gameboy-late` |
| 3 | `speakDuring()` | Toggle `Show target` to compare continuous gradient against emergent pixel texture. | Expand `Dither (colour target)`, click `Show target`. | `02-dither-target-overlay` |
| 4 | `speakDuring()` | `Dither-CA — PICO-8 rainbow, radius 2`: 16 colors weave across a 5×5 neighborhood. | Load preset (`updateRate=0.5`); steps `5`, `40`, `140`. | `03a-dither-pico8-early`, `03b-dither-pico8-mid`, `03c-dither-pico8-late` |
| 5 | `speakDuring()` | Expand `Embed widget` and click `Export JSON` to share or embed any configuration. | Expand `Embed widget`, expand `Presets & sharing`, click `Export JSON`. | `04-embed-and-export` |
| 6 | `say()` | Series wrap-up connecting all five episodes. | Outro splash. | — |

- **Reader Callout:** Try [Experiment 7](./04-ui-experiments.md#experiment-7-dither-ca-halftoning--the-asynchronous-update-trick).
