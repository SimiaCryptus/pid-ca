import { test, expect } from "@playwright/test";
import {
  applyDemoPatch,
  captureEvolution,
  demoClickCanvas,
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
    "PID-CA also hosts a bioelectrical membrane domain modeling excitable media, complete with voltage thresholds, hysteresis gates, and refractory recovery.",
  wavefront:
    "In Membrane mode, cells cross threshold to fire bright white spikes, then fall into red refractory recovery wakes that shape ongoing spatial waves.",
  stimulate:
    "Switch on the voltage overlay and click the canvas to inject fresh depolarizing stimulus pulses that perturb the surrounding excitable sheet.",
  pacemaker:
    "In Membrane — pacemaker train, a clamped center cell breaks symmetry and radiates periodic concentric target rings across the voltage field.",
  homeostat:
    "Finally, Membrane — PID homeostat replaces passive membrane leak with a per-cell PID controller, uniting excitable spiking with integral adaptation and vivid voltage clusters.",
  closing:
    "Switch between membrane-only and PID-homeostat modes to study excitable wave dynamics and adaptive voltage regulation side by side.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "04-bioelectrical-membrane",
    title: "Episode 4 — Bioelectrical Membrane & Excitable Waves",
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

test("Episode 4: Bioelectrical membrane and excitable wave propagation", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 4",
    title: "Bioelectrical Membrane & Excitable Waves",
    subtitle:
      "Simulate excitable spiking waves, interactive stimulus pulses, pacemaker rings, and PID-homeostat accommodation.",
    commands: ["Excitable Waves", "Pacemaker Rings", "PID Homeostat"],
  });

  await page.goto(appUrl);
  await expect(page.locator("#grid-canvas")).toBeVisible();
  await waitForRender(page);

  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.wavefront, async () => {
    await loadPreset(
      page,
      "Membrane — spiral waves / reentry",
      paced,
      250,
    );
    await applyDemoPatch(
      page,
      {
        gridWidth: 140,
        gridHeight: 100,
        boundary: "toroidal",
        vRest: -52,
        vThreshold: -55,
        vClose: -75,
        vRelease: -95,
        kLeak: 0.06,
        kCoupling: 0.09,
        kRelease: 0.65,
        closeMode: "hysteresis",
        minOpenTicks: 3,
        resetPeriod: 14,
        membraneInit: "noisy-rest",
        membraneJitter: 24,
        noiseAmplitude: 1.2,
        overlay: "none",
        stepsPerSecond: 60,
        maxStepsPerFrame: 10,
      },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await expect(page.locator("#status")).toContainText("firing");
    await captureEvolution(page, demo, [
      {
        minSteps: 12,
        slug: "01a-excitable-early",
        caption: "Excitable membrane (early): initial wave of firing cells and red refractory wakes.",
      },
      {
        minSteps: 65,
        slug: "01b-excitable-mid",
        caption: "Excitable membrane (mid): sustained white firing fronts and refractory trails.",
      },
      {
        minSteps: 130,
        slug: "01c-excitable-late",
        caption: "Excitable membrane (late): continuously churning excitable wave sheet.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.stimulate, async () => {
    await applyDemoPatch(page, {
      overlay: "voltage",
      overlayScale: 8,
      membraneTool: "stimulus",
      brushSize: 6,
      stimulusAmplitude: 35,
      stimulusMode: "pulse",
    });
    await demoClickCanvas(page, 0.3, 0.35, paced, 200);
    await waitForRender(page);
    await demo.capture(
      page,
      "02a-stimulus-pulse-1",
      "Voltage overlay after injecting first depolarizing stimulus pulse.",
    );

    await demoClickCanvas(page, 0.72, 0.65, paced, 200);
    await waitForRender(page);
    await demo.capture(
      page,
      "02b-stimulus-pulse-2",
      "Second depolarizing stimulus pulse injected on the opposite quadrant.",
    );

    const baseStep = await page.evaluate(
      () =>
        (
          window as unknown as {
            PIDCA?: { simulation?: { stats?: { step?: number } } };
          }
        ).PIDCA?.simulation?.stats?.step ?? 0,
    );
    await captureEvolution(page, demo, [
      {
        minSteps: baseStep + 45,
        slug: "02c-stimulus-evolved",
        caption: "Stimulus perturbations dispersing through the active membrane potential field.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.pacemaker, async () => {
    await loadPreset(page, "Membrane — pacemaker train", paced, 250);
    await applyDemoPatch(
      page,
      {
        gridWidth: 140,
        gridHeight: 100,
        boundary: "fixed",
        vRest: -52,
        vThreshold: -55,
        vClose: -75,
        vRelease: -95,
        kLeak: 0.06,
        kCoupling: 0.11,
        kRelease: 0.65,
        closeMode: "timed",
        minOpenTicks: 3,
        resetPeriod: 12,
        membraneInit: "pacemaker",
        clampVoltage: -100,
        noiseAmplitude: 0,
        overlay: "voltage",
        overlayScale: 8,
        stepsPerSecond: 60,
        maxStepsPerFrame: 10,
      },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await captureEvolution(page, demo, [
      {
        minSteps: 105,
        slug: "03a-pacemaker-early",
        caption: "Pacemaker train (early): phase-locked disk forming around the clamped center.",
      },
      {
        minSteps: 132,
        slug: "03b-pacemaker-mid",
        caption: "Pacemaker train (mid): concentric voltage rings radiating outward.",
      },
      {
        minSteps: 142,
        slug: "03c-pacemaker-late",
        caption: "Pacemaker train (late): expanding annular target ring across the membrane.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.homeostat, async () => {
    await loadPreset(
      page,
      "Membrane — PID homeostat (accommodation)",
      paced,
      250,
    );
    await applyDemoPatch(
      page,
      {
        gridWidth: 140,
        gridHeight: 100,
        boundary: "toroidal",
        vRest: -70,
        vTarget: -52,
        kp: 0.06,
        ki: 0.008,
        kd: 0.05,
        integralClamp: true,
        integralMin: -12,
        integralMax: 12,
        vThreshold: -55,
        vClose: -75,
        vRelease: -95,
        kCoupling: 0.05,
        kRelease: 0.65,
        closeMode: "hysteresis",
        minOpenTicks: 2,
        resetPeriod: 12,
        membraneInit: "noisy-rest",
        membraneJitter: 22,
        noiseAmplitude: 1.0,
        overlay: "voltage",
        overlayScale: 8,
        stepsPerSecond: 60,
        maxStepsPerFrame: 10,
      },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await expect(page.locator("#status")).toContainText("mean I");
    await captureEvolution(page, demo, [
      {
        minSteps: 45,
        slug: "04a-homeostat-early",
        caption: "PID homeostat (early): adaptive voltage field organizing into warm/cool regions.",
      },
      {
        minSteps: 90,
        slug: "04b-homeostat-mid",
        caption: "PID homeostat (mid): integral accommodation driving patterned wave clusters.",
      },
      {
        minSteps: 175,
        slug: "04c-homeostat-late",
        caption: "PID homeostat (late): vivid multi-ring adaptive bioelectrical clusters.",
      },
    ]);
  });

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
