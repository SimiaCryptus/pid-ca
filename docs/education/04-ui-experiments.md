# Hands-On UI Experiments: PID-Regulated Cellular Automaton

> **How to use this guide:** Seven self-guided mini-labs ordered from introductory to advanced. Each follows the **Predict → Observe → Explain → Go Further** cycle using exact UI labels and empirically verified settings from [02-cli-and-discovery.md](./02-cli-and-discovery.md).

---

## Getting Started in the UI

### Launching the App

Because `pid-ca` uses native ES modules, serve it over local HTTP (do not open `index.html` directly via `file://`):

```bash
cd Math/experiments/pid-ca && python3 -m http.server 8080
# Open http://localhost:8080/index.html
```

### Essential Controls

- **Floating Top HUD Bar:** `▶ Play` / `⏸ Pause` (`Space`), `⏭ Step` (`.`), `↺ Reset` (`R`), `✕ Clear` (`C`), `🎲 Reseed`, and `⛶ Fullscreen` on the left; live telemetry and **`⚙ Settings`** (`S` or `,`) on the right. Press `H` to toggle a clean, hidden HUD.
- **Centralized `⚙ Settings` Popup (`S` or `,`):** Dockable to the right side (`◧`) and searchable via `Filter settings…`. Organized into five tabs:
  - **Simulation:** `Presets`, `★ Favorites`, `Model`, `Grid & topology`, `Target`, `PID gains`, `State expression`, `Membrane (bioelectrical)`, `Dither (colour target)`, `Initialisation`, and `Playback`.
  - **Tools:** `Painting` (brush, target-field drawing tools) and `Grid Actions`.
  - **Visuals:** `Display` (`Diagnostic overlay`, cell size), `Colours`, and `Color Theme`.
  - **Embed:** `Share & JSON` (`Copy share link`, JSON import/export) and `Embed widget`.
  - **About:** Overview, shortcuts, and deep-dive links.
- **Live Telemetry (top-right HUD):** Displays live metrics (`step`, `steps/s`, `active`, `mean |e|`, `Σe²`, `mean I` in PID mode; `firing`, `refractory`, `mean V` in Membrane mode; `global Δ`, `grid mean`, `target mean` in Dither-CA).
- **Reproducibility:** Open `Simulation → Initialisation` and set `RNG seed` to `1234` before clicking `Reset` if you want your run to match the exact numbers reported below. Leaving your own random seed still reproduces every qualitative phenomenon cleanly.
- **Interactive Painting:** Click/drag directly on the canvas to paint active cells (or stimuli/targets depending on mode); **Shift-drag** (or right-drag) erases. Double-click any slider to reset it to its default.

---

## Experiment 1: Mapping the PI Damping Progression

- **Difficulty:** Introductory · **Estimated Time:** 3–4 min · **Related Phenomenon:** [P1](./03-phenomena-catalog.md#p1-pi-damping-progression-frozen--complex--oscillatory) · **Video:** [Episode 1](./05-series-plan.md#episode-1-pid-ca-overview--damping-regimes)
- **Goal:** Watch proportional gain $K_p$ alone sweep a PI-controlled lattice from frozen patchworks through complex organic domains to lively waves.

### Starting Setup

1. Open **`⚙ Settings`** (`S`), expand `Simulation → Presets`, select **`Default — binary threshold`**, and click **`Load preset`**.
1. Expand `PID gains` (in **Simulation**) and set **`Kd (derivative)`** to **`0`**, **`Ki (integral)`** to **`0.02`**, and **`Kp (proportional)`** to **`0.1`**.
1. Expand `Initialisation`, confirm **`RNG seed`** is **`1234`**, and click **`Reset`**.

### Before You Run (Predict)

- With $K_d = 0$ and a very small proportional gain ($K_p = 0.1$), will the grid keep churning forever, or will it settle into a frozen pattern?
- When you turn $K_p$ up 10× (to `1.0`), will `mean |e|` go *down* (stronger correction) or *up* (overshoot)?

### Steps

1. Click **`Play`** and watch for ~5 seconds (~100 steps). Note `active` and `mean |e|` in the top-right HUD telemetry.
1. Without pausing, drag **`Kp (proportional)`** to **`0.25`** and watch for ~6 seconds.
1. Now drag **`Kp (proportional)`** to **`1`** and watch for ~6 seconds.

### What to Observe

- At **`Kp = 0.1`**, the random speckles rapidly knit into a calm, static maze that nearly stops moving (`active ≈ 50.0%`, low `Σe²`).
- At **`Kp = 0.25`**, boundaries come alive—organic teal islands slowly breathe, merge, and split.
- At **`Kp = 1`**, the grid erupts into fast rippling waves, and `Σe²` jumps more than 4× compared to `Kp = 0.1`.

### What Just Happened (Explain)

With $K_d = 0$, every cell balances immediate proportional drive ($K_p e_t$) against slow integral memory ($I_t$). At $K_p = 0.1$, memory dominates and holds cells in quiet local equilibria; at $K_p = 1.0$, immediate reactions overpower memory so neighbors repeatedly overshoot each other's target of `4` active neighbors.

### Try This Next (Go Further)

- Find the smallest **`Kp (proportional)`** between `0.10` and `0.30` where motion never fully freezes.
- Set **`Ki (integral)`** to **`0`** while at `Kp = 0.25` and watch how removing memory changes the texture.

---

## Experiment 2: Breaking the Synchronous Derivative Lock

- **Difficulty:** Introductory · **Estimated Time:** 3–5 min · **Related Phenomenon:** [P2](./03-phenomena-catalog.md#p2-synchronous-derivative-lock-and-how-to-break-it) · **Video:** [Episode 1](./05-series-plan.md#episode-1-pid-ca-overview--damping-regimes)
- **Goal:** Experience why positive derivative gain $K_d$ causes global period-2 blinking on a synchronous binary grid—and discover two ways to shatter that lock.

### Starting Setup

1. In `Simulation → Presets`, select **`Default — binary threshold`** (`Target T = 4, Kp = 1, Ki = 0.02, Kd = 0.4`) and click **`Load preset`**.
1. Click **`Reset`**.

### Before You Run (Predict)

- In engineering textbooks, derivative gain $K_d$ *damps* oscillations. When you press `Play` with `Kd = 0.4`, will the grid settle smoothly or strobe?

### Steps

1. Click **`Play`** and watch for ~4 seconds. Look closely at `mean |e|` and `Σe²` in the top-right HUD telemetry.
1. Click **`Pause`**, then click **`Step`** (or press `.`) four times in a row to watch individual ticks in slow motion.
1. Now break the lock: open `Target` and set **`Target T (active neighbours)`** to **`3.5`**. Open `PID gains` and set **`Kp (proportional)`** to **`0.8`**, **`Ki (integral)`** to **`0.12`**, **`Kd (derivative)`** to **`0.35`**, **`Integral min`** to **`-6`**, and **`Integral max`** to **`6`**.
1. Click **`Reset`** and **`Play`** for ~8 seconds.

### What to Observe

- Under the default settings, single-stepping reveals the entire lattice flipping `0 ↔ 1` on every tick (`mean |e| = 4.000`, `Σe² = 153600` on 120×80).
- With **`Target T = 3.5`** and **`Ki = 0.12`**, the strobing breaks apart into expanding geometric wave domains and textured labyrinths (`active ≈ 43.9%`, close to $3.5 / 8 = 43.75\%$).

### What Just Happened (Explain)

When every cell flips together from 0 to 8 active neighbors, $e_t$ jumps from $+4$ to $-4$, producing a giant discrete derivative $e_t - e_{t-1} = -8$. Positive $K_d$ amplifies that kick and locks the grid into period-2 blinking. Shifting $T$ to `3.5` makes the average error over a blink cycle non-zero ($-0.5$), allowing $I_t$ to ramp up and shatter the global lock.

### Try This Next (Go Further)

- Reload `Default — binary threshold`, change **`Boundary condition`** (under `Grid & topology`) from `Toroidal (wrap)` to **`Fixed (dead border)`**, and watch edge defects chew inward through the blinking lock.
- At `Target T = 5`, `Kp = 0.9`, `Kd = 0.85`, `Ki = 0.2`, uncheck **`Clamp integral (anti-windup)`** and watch `Σe²` collapse by an order of magnitude!

---

## Experiment 3: Exposing Hidden Frustration in the I-Field

- **Difficulty:** Introductory · **Estimated Time:** 3–4 min · **Related Phenomenon:** [P3](./03-phenomena-catalog.md#p3-integral-frustration-vortices) · **Video:** [Episode 1](./05-series-plan.md#episode-1-pid-ca-overview--damping-regimes) & [Episode 3](./05-series-plan.md#episode-3-expression-regimes-custom-topologies--signed-states)
- **Goal:** Visualize the hidden integral memory buffer $I_t(c)$ and see how an impossible fractional target ($T = 3.5$) creates frozen blue/amber vortex labyrinths.

### Starting Setup

1. In `Simulation → Presets`, select **`Frustration vortices (I-field)`** and click **`Load preset`**.
1. Click **`Reset`**.

### Before You Run (Predict)

- No cell can ever have *exactly* `3.5` active integer neighbors. Where will the largest positive (amber) and negative (blue) integral memories pile up?

### Steps

1. Click **`Play`** and watch for ~10 seconds (~180 steps).
1. Switch to the **Visuals** tab, expand `Display`, and toggle **`Diagnostic overlay`** between **`Integral I_t (frustration)`**, **`None (states only)`**, and **`Error e_t`**.
1. Next, in `Simulation → Presets`, load **`Semantic regulatory modes (3-state)`**, set `Target T = 3.5`, `Ki = 0.22`, `Kd = 0.35`, click **`Reset`** and **`Play`**.

### What to Observe

- In `Frustration vortices`, glowing cobalt-blue (overcrowded) and hot-amber (starved) bands twist into a nearly motionless labyrinth with pinned vortex cores.
- In `Semantic regulatory modes`, bright **amber** cells (P/D-dominant) flash first, then steadily hand off to a **teal** (integral-dominant) labyrinth studded with occasional amber defect sparks.

### What Just Happened (Explain)

Because $e_t = 3.5 - N_t$ is never zero, every cell accumulates integral memory until it hits the anti-windup clamp (`±6`). Neighboring cells settle into alternating frustrated bands whose spatial average satisfies `3.5`, while the `semantic` expression mode directly color-codes whether instantaneous drive (amber) or stored memory (teal) is in charge.

### Try This Next (Go Further)

- Double **`Integral min` / `Integral max`** from `±6` to `±12` and notice how deeper memory buffers slow down transitions.

---

## Experiment 4: Programmable Morphogenesis & Self-Healing Scars

- **Difficulty:** Intermediate · **Estimated Time:** 5–7 min · **Related Phenomenon:** [P4](./03-phenomena-catalog.md#p4-programmable-morphogenesis--self-healing) · **Video:** [Episode 2](./05-series-plan.md#episode-2-programmable-morphogenesis--target-fields)
- **Goal:** Sculpt living textures using radial and text target fields, then inflict physical damage on the grid and watch integral feedback heal the wound.

### Starting Setup

1. In `Simulation → Presets`, select **`Text target field (auto-fit, multi-line)`** and click **`Load preset`**.
1. Click **`Reset`**.

### Before You Run (Predict)

- Starting from uniform random noise, how many steps will it take for the text `PID CA` to become legible?
- If you erase an "X"-shaped scar through a self-healing texture, will it heal from the *edges inward* or pop back up *inside the hole* simultaneously?

### Steps

1. Click **`Play`** and watch for ~6 seconds (~120 steps) as random static crystallizes into **`PID CA`**.
1. Expand `Simulation → Target`, replace the text inside **`Text (newlines allowed)`** with **`MATH`** (or your own initials), and click **`Re-render text`**. Watch the old letters dissolve while the new ones grow!
1. Now load **`Self-healing texture (paint to damage)`** from `Simulation → Presets`, set `Target T = 3.5, Kp = 0.55, Ki = 0.18, Kd = 0.25`, switch to `Tools → Painting` and set **`Brush size (cells)`** to **`9`**, click **`Reset`** and **`Play`** for ~6 seconds.
1. Click **`Pause`**, hold **Shift** and drag an **X** across the canvas to erase a wide scar.
1. Click **`Play`** and watch the scar for ~8 seconds.

### What to Observe

- Live-edited text morphs cleanly within ~50–100 steps without resetting the simulation.
- After erasing the scar, cells inside the empty wound rapidly build up positive integral error and regrow waves that seal the gap completely.

### What Just Happened (Explain)

Every cell only needs to know its own local setpoint $T(c)$. Inside a freshly erased scar, $N_t(c) = 0$ creates a strong positive error $e_t = T(c)$, driving $I_t$ upward until the missing tissue regenerates. CLI lesion benchmarks (Suite S4b) confirm that PI control (`Kd = 0`) heals radial wounds with **3.8× lower residual error** than memoryless P-only control.

### Try This Next (Go Further)

- Load **`Programmable morphogenesis (radial T)`**, note `Σe²`, then set **`Kd (derivative)`** to **`0`** and watch `Σe²` drop nearly in half while the radial core sharpens.
- Repeat the scar-erasing test with **`Ki (integral)`** set to **`0`** and compare how poorly the wound heals.

---

## Experiment 5: Chess-Knight Topologies & Signed Multi-Level Fields

- **Difficulty:** Intermediate · **Estimated Time:** 4–5 min · **Related Phenomenon:** [P5](./03-phenomena-catalog.md#p5-non-local-topologies--signed-multi-level-fields) · **Video:** [Episode 3](./05-series-plan.md#episode-3-expression-regimes-custom-topologies--signed-states)
- **Goal:** Break free from 8-neighbor binary grids by wiring non-local knight-move links and expanding states to a 13-level signed field (`-6 … +6`).

### Starting Setup

1. In `Simulation → Presets`, select **`Custom link table — knight moves`** and click **`Load preset`**.
1. Expand `Simulation → Grid & topology` so you can see the interactive 5×5 **`Custom link table`**.

### Before You Run (Predict)

- If each cell only listens to its 8 chess-knight neighbors (never its immediate adjacent cells), what kind of micro-texture will form?

### Steps

1. Click **`Play`** and watch for ~10 seconds as non-local islands sharpen into interleaved checkerboard sub-lattices.
1. While running, click 2–3 dark squares in the 5×5 **`Custom link table`** to add asymmetric links and watch the pattern immediately skew.
1. Next, load **`Signed level field (−6 … +6)`** from `Simulation → Presets`, click **`Reset`**, and click **`Play`** for ~8 seconds.

### What to Observe

- Knight moves produce crisp, interleaved parity lattices that look completely different from Moore blobs.
- `Signed level field` replaces binary teal/dark cells with a smooth 13-tone purple/blue/teal/amber bipolar equilibrium centered at `Target T = 0`.

### What Just Happened (Explain)

The PID controller only cares about the scalar mismatch $e_t = T - N_t(c)$. Replacing the Moore box with a custom convolution mask changes which spatial wavelengths feedback amplifies; switching `Neighbour measure` to `Signed sum of neighbour states` with `levels` expression turns discrete switching into a quasi-continuous field.

### Try This Next (Go Further)

- Load **`Custom link table — anisotropic cross`** to see 2D growth collapse into horizontal 1D bands, then click the vertical center links in the 5×5 mask to restore 2D symmetry live.

---

## Experiment 6: Excitable Membranes & Adaptive PID Homeostasis

- **Difficulty:** Advanced · **Estimated Time:** 5–6 min · **Related Phenomenon:** [P6](./03-phenomena-catalog.md#p6-excitable-membrane--pid-homeostat-accommodation) · **Video:** [Episode 4](./05-series-plan.md#episode-4-bioelectrical-membrane--excitable-waves)
- **Goal:** Explore excitable spiking waves, interactive stimulus pulses, pacemaker rings, and adaptive PID-homeostat voltage clusters.

### Starting Setup

1. In `Simulation → Presets`, select **`Membrane — PID homeostat (accommodation)`** and click **`Load preset`**.
1. Configure the CLI-confirmed active homeostat parameters:
   - `Grid & topology`: **`Boundary condition`** = `Toroidal (wrap)`.
   - `Membrane (bioelectrical)`: **`V_target (homeostat setpoint)`** = `-52`, **`V_close (hysteresis edge)`** = `-75`, **`V_release (open-gate target)`** = `-95`, **`k_coupling (gap junction)`** = `0.05`, **`k_release (open-gate rate)`** = `0.65`, **`resetPeriod (refractory ticks)`** = `12`, **`Initial condition`** = `Noisy rest`, **`Initial voltage jitter σ`** = `22`, **`Noise amplitude (per-tick dV)`** = `1`.
   - `PID gains`: **`Ki (integral)`** = `0.008`, **`Integral min`** = `-12`, **`Integral max`** = `12`.
1. Click **`Reset`**.

### Before You Run (Predict)

- With `V_target = -52` slightly *above* `V_threshold = -55`, will the entire sheet fire all at once forever, or will refractoriness (`resetPeriod = 12`) and integral adaptation organize it into rhythmic spatial clusters?

### Steps

1. Click **`Play`** and watch for ~8 seconds (~150 steps). Notice `firing`, `refractory`, `mean V`, and `mean I` in the top-right HUD telemetry.
1. Switch to `Tools → Painting`, ensure **`Membrane paint target`** is **`Inject stimulus current`**, set **`Brush size (cells)`** to `6` and **`Stimulus amplitude (dV/tick)`** to `35`, then click two different spots on the canvas to inject depolarizing pulses.
1. Finally, load **`Membrane — chatter (deliberate failure mode)`** from `Simulation → Presets` and press **`Play`** to see what happens when `resetPeriod = 0` and the hysteresis gap vanishes.

### What to Observe

- In `pid-homeostat`, warm/cool adaptive voltage regions emerge and pulse with vivid multi-ring spiking clusters (`period ≈ 14` ticks).
- In `Membrane — chatter`, removing refractoriness and hysteresis causes gates to buzz erratically at the threshold boundary.

### What Just Happened (Explain)

In `pid-homeostat`, the per-cell PID replaces passive membrane leak. Integral memory $I_t$ provides **biological accommodation** (adapting to slow drifts while letting fast shocks fire—raising slow-ramp firing thresholds 3.3× in CLI Suite S6b), while `resetPeriod` enforces a clean recovery wake behind every spike.

### Try This Next (Go Further)

- Load **`Membrane — pacemaker train`**, set `V_rest = -52`, `V_close = -75`, `V_release = -95`, `k_coupling = 0.11`, `clampVoltage = -100`, `Diagnostic overlay = Membrane potential V`, click **`Reset`** and **`Play`** to watch concentric target rings radiate from the clamped center.

---

## Experiment 7: Dither-CA Halftoning & the Asynchronous Update Trick

- **Difficulty:** Intermediate · **Estimated Time:** 4–5 min · **Related Phenomenon:** [P7](./03-phenomena-catalog.md#p7-dither-ca-parallel-halftoning--the-synchronous-flicker-trap) · **Video:** [Episode 5](./05-series-plan.md#episode-5-dither-ca-colour-palettes--embedding)
- **Goal:** Watch a 4-color palette self-organize into a smooth halftone gradient—and see why asynchronous partial updates (`Update rate < 1`) are essential to prevent flicker.

### Starting Setup

1. In `Simulation → Presets`, select **`Dither-CA — Game Boy sunrise (radial)`** and click **`Load preset`**.
1. Click **`Reset`**.

### Before You Run (Predict)

- Right now **`Update rate (fraction of cells / step)`** is `0.7` (70% of pixels update per tick). If you raise it to **`1`** (100% of pixels update simultaneously), will the picture converge *faster* and *cleaner*, or get worse?

### Steps

1. Click **`Play`** and watch for ~5 seconds (~120 steps). Notice `global Δ` drop and the 4 flat posterized rings dissolve into a smooth geometric dither.
1. Expand `Dither (colour target)` and click **`Show target`** (then click again to hide) to compare the continuous radial gradient against the 4-color dithered lattice.
1. Now drag **`Update rate (fraction of cells / step)`** up to **`1`** and watch the canvas for ~4 seconds.
1. Drag **`Update rate`** back down to **`0.7`** and watch the flicker immediately heal into a calm, crisp halftone.

### What to Observe

- At **`Update rate = 0.7`**, pixel flipping drops to nearly zero (`A_∞ = 0.0006`, `SSIM = 0.935`) as a crisp 4-green dither locks in.
- At **`Update rate = 1`**, the image breaks into shimmering period-2 checkerboard flicker (`A_∞ = 0.39`) and tonal smoothness visibly degrades.

### What Just Happened (Explain)

When every pixel updates simultaneously, adjacent dark pixels all jump to bright on the same tick—overshooting the target color and forcing everyone back to dark on the next tick. Updating a random 70% subset each tick breaks lockstep symmetry so neighboring pixels can cooperatively average to the exact target tone.

### Try This Next (Go Further)

- Load **`Dither-CA — PICO-8 rainbow, radius 2`** to watch 16 colors mix across a 5×5 neighborhood.
- Open **`Dither-CA — your picture (upload or URL)`**, upload any photo from your computer, and click **`Palette from target`** to let k-means extract custom inks!

---

## Open-Ended Exploration Challenges

1. **The Custom Glyph Sculptor:** Set `Simulation → Target → Target mode = Painted field T(c)` and `Tools → Painting → Paint layer = Target field T(c)`, switch `Visuals → Display → Diagnostic overlay` to `Target field T(c)`, and hand-draw a maze or smiley face with `Target paint value = 6` against background `target = 2`. Tune `Kp, Ki, Kd` until the living CA texture traces your drawing cleanly without flickering.
1. **Design a Glider-Like Directional Wave:** Open `Simulation → Grid & topology`, set `Neighbourhood = Custom (binary link table)` with `radius = 2`, and enable an *asymmetric* cluster of links (for example, only the left-side cells of the 5×5 window). Can you make patterns drift steadily across the torus in one direction?
1. **Zero-Build Embed Challenge:** Once you discover a favorite regime (and customize its colors under `Visuals → Colours`), open **`Embed → Embed widget`** to inspect the self-contained HTML snippet, or click **`Copy share link`** in **`Embed → Share & JSON`** (or **`🔗 Share ▾`** in the settings footer) to encode your exact configuration into a URL hash.

---

## Troubleshooting & UI Tips

- **The whole grid is flashing wildly (`mean |e| = 4.000`):** You hit the synchronous derivative lock (**Experiment 2**). Set `Kd (derivative)` to `0`, or shift `Target T` to `3.5` with `Ki >= 0.12`.
- **The canvas looks blank or frozen at step 0:** Check that the toolbar button says `Pause` (meaning it is running), not `Play`. If you loaded a `Membrane` preset and nothing moves, check `V_rest` vs. `V_threshold` or click the canvas with `Inject stimulus current`.
- **Simulation feels too slow or too fast:** Open `Simulation → Playback` and adjust **`Steps per second`** (default `20`, range `0.5–240`). For large grids (`> 200×200`), lower `Steps per second` or shrink `Grid width` / `Grid height`.
- **Membrane voltage saturates to solid orange/blue checkerboard:** You exceeded the diffusion stability limit ($k_{\text{coup}} \cdot Z > 1$). Lower `k_coupling` below `0.11` (for Moore radius 1) and click `Reset`.
