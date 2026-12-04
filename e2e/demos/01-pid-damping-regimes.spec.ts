import { test, expect } from "@playwright/test";
import {
  applyDemoPatch,
  captureEvolution,
  clickToolbar,
  ensurePlaying,
  installDemoCursor,
  loadPreset,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  waitForRender,
  type EpisodeContext,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Welcome to the PID-Regulated Cellular Automaton. Every cell runs a local proportional, integral, and derivative controller to steer its active-neighbor count toward a target.",
  playDefault:
    "Press Play to start the binary threshold model. Watch the live status bar track step count, active density, mean absolute error, and integral memory as geometric domains erupt across the lattice.",
  underdamped:
    "Switching to Under-damped ripples raises proportional gain and lowers damping. Clusters nucleate and sprout rippling, breathing wavefronts across the toroidal grid.",
  criticallyDamped:
    "Critically-damped blobs balance proportional drive against derivative braking, settling into smooth, self-maintaining organic clusters with finely textured rims.",
  frustration:
    "With strong integral gain, Frustration vortices accumulate persistent error. The diagnostic I-field overlay reveals where cells push hardest, erupting into labyrinthine vortex textures.",
  closing:
    "Tuning just three gains — Kp, Ki, and Kd — spans rippling clusters, stable morphogenesis, and frustrated vortex labyrinths.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "01-pid-damping-regimes",
    title: "Episode 1 — PID-CA Overview & Damping Regimes",
    narrationLines: Object.values(NARRATION),
  });
});

test.beforeEach(({}, testInfo) => {
  ep?.demo.startSection(testInfo.title);
});

test.afterEach(async ({ page }, testInfo) => {
  const video = page.video();
  if (video) {
    rawVideoPath = await video.path();
  }
  passed = testInfo.status === "passed";
  ep?.demo.endSection(passed ? "passed" : "failed", testInfo.duration);
});

test.afterAll(async () => {
  await ep?.stopAll(passed, rawVideoPath);
});

test("Episode 1: PID-CA overview and damping regimes", async ({ page }) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 1",
    title: "PID-CA Overview & Damping Regimes",
    subtitle:
      "Per-cell feedback control: compare under-damped ripples, critically-damped blobs, and integral frustration vortices.",
    commands: ["PID Feedback", "Damping Regimes", "I-Field Overlay"],
  });

  await page.goto(appUrl);
  await expect(page.locator("#grid-canvas")).toBeVisible();
  await expect(page.locator("#playback button.primary")).toHaveText("Play");
  await waitForRender(page);

  await applyDemoPatch(
    page,
    {
      target: 3.5,
      kp: 0.8,
      ki: 0.12,
      kd: 0.35,
      integralMin: -6,
      integralMax: 6,
      stepsPerSecond: 90,
      maxStepsPerFrame: 12,
    },
    { reset: true },
  );

  await narrator.say(page, NARRATION.intro);
  await demo.capture(
    page,
    "01-initial-workspace",
    "Initial PID-CA workspace auto-sized to fill the display area.",
  );

  await narrator.speakDuring(page, NARRATION.playDefault, async () => {
    await clickToolbar(page, "Play", paced, 250);
    await captureEvolution(page, demo, [
      {
        minSteps: 130,
        slug: "02a-default-early",
        caption: "Binary threshold model (early): seeds nucleating into expanding wave domains.",
      },
      {
        minSteps: 185,
        slug: "02b-default-mid",
        caption: "Binary threshold model (mid): interacting geometric wave domains across the lattice.",
      },
      {
        minSteps: 250,
        slug: "02c-default-late",
        caption: "Binary threshold model (late): rich self-organized labyrinthine textures.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.underdamped, async () => {
    await loadPreset(page, "Under-damped ripples", paced, 250);
    await applyDemoPatch(
      page,
      {
        target: 3.6,
        kp: 2.2,
        ki: 0.14,
        kd: 0.05,
        stepsPerSecond: 90,
        maxStepsPerFrame: 12,
      },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await captureEvolution(page, demo, [
      {
        minSteps: 25,
        slug: "03a-underdamped-early",
        caption: "Under-damped ripples (early): high Kp forms oscillating clusters.",
      },
      {
        minSteps: 120,
        slug: "03b-underdamped-mid",
        caption: "Under-damped ripples (mid): clusters sprout striped oscillatory wavefronts.",
      },
      {
        minSteps: 220,
        slug: "03c-underdamped-late",
        caption: "Under-damped ripples (late): breathing ribbed islands across the lattice.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.criticallyDamped, async () => {
    await loadPreset(page, "Critically-damped blobs", paced, 250);
    await applyDemoPatch(
      page,
      {
        target: 3.5,
        kp: 0.65,
        ki: 0.12,
        kd: 0.75,
        integralMin: -6,
        integralMax: 6,
        initialDensity: 0.45,
        stepsPerSecond: 90,
        maxStepsPerFrame: 12,
      },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await captureEvolution(page, demo, [
      {
        minSteps: 20,
        slug: "04a-critical-early",
        caption: "Critically-damped blobs (early): smooth organic domains coalescing.",
      },
      {
        minSteps: 100,
        slug: "04b-critical-mid",
        caption: "Critically-damped blobs (mid): derivative braking stabilizes blob boundaries.",
      },
      {
        minSteps: 200,
        slug: "04c-critical-late",
        caption: "Critically-damped blobs (late): self-maintaining clusters with fine edge texture.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.frustration, async () => {
    await loadPreset(page, "Frustration vortices (I-field)", paced, 250);
    await applyDemoPatch(
      page,
      {
        stepsPerSecond: 90,
        maxStepsPerFrame: 12,
      },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await captureEvolution(page, demo, [
      {
        minSteps: 45,
        slug: "05a-frustration-early",
        caption: "Frustration vortices (early): integral memory accumulating across the I-field.",
      },
      {
        minSteps: 95,
        slug: "05b-frustration-mid",
        caption: "Frustration vortices (mid): locked cells erupting into blue/amber vortex stripes.",
      },
      {
        minSteps: 180,
        slug: "05c-frustration-late",
        caption: "Frustration vortices (late): full labyrinthine I-field with persistent vortex cores.",
      },
    ]);
  });

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
