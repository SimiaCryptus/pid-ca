import { test, expect } from "@playwright/test";
import {
  applyDemoPatch,
  captureEvolution,
  closeSettings,
  ensurePlaying,
  installDemoCursor,
  loadPreset,
  setSectionExpanded,
  setSettingsDocked,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  waitForAppReady,
  type EpisodeContext,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Beyond binary thresholds, PID-CA supports pluggable state-expression regimes, custom convolution link tables, and signed multi-level states.",
  semantic:
    "In Semantic regulatory modes, three states color-code which controller term dominates: amber cells respond to proportional and derivative drive, then hand off to teal integral-driven labyrinths.",
  knightMoves:
    "Switching to Custom link table — knight moves connects each cell only to its eight chess-knight offsets, weaving non-local interleaved lattices.",
  signedLevels:
    "Finally, Signed level field expands states from minus six to plus six and sums signed neighbors, producing smooth multi-tone morphogenesis with the u-signal overlay.",
  closing:
    "Expression strategies and custom neighborhoods let you explore a vast family of discrete feedback automata from one interface.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "03-custom-topologies-and-signed-states",
    title: "Episode 3 — Expression Regimes, Custom Topologies & Signed States",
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

test("Episode 3: Expression regimes, custom topologies, and signed states", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 3",
    title: "Expression Regimes, Custom Topologies & Signed States",
    subtitle:
      "Inspect 3-state semantic modes, chess-knight custom neighborhood masks, and 13-level signed fields.",
    commands: ["Semantic 3-State", "Custom Link Mask", "Signed Levels ±6"],
  });

  await page.goto(appUrl);
  await waitForAppReady(page);

  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.semantic, async () => {
    await loadPreset(page, "Semantic regulatory modes (3-state)", paced, 250);
    await applyDemoPatch(
      page,
      {
        target: 3.5,
        kp: 1.1,
        ki: 0.22,
        kd: 0.35,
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
        slug: "01a-semantic-early",
        caption: "3-state semantic mode (early): amber P/D-driven domains dominating initially.",
      },
      {
        minSteps: 60,
        slug: "01b-semantic-mid",
        caption: "3-state semantic mode (mid): teal integral-driven stripes overtaking amber clusters.",
      },
      {
        minSteps: 160,
        slug: "01c-semantic-late",
        caption: "3-state semantic mode (late): integral-dominant teal labyrinth with amber defect sparks.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.knightMoves, async () => {
    await loadPreset(page, "Custom link table — knight moves", paced, 250, {
      closeAfter: false,
    });
    await applyDemoPatch(
      page,
      { stepsPerSecond: 100, maxStepsPerFrame: 16 },
      { reset: true },
    );
    await setSettingsDocked(page, true, paced, 200);
    await setSectionExpanded(page, "Grid & topology", true, paced);
    await ensurePlaying(page, paced);
    await expect(page.locator(".mask-grid .mask-cell")).toHaveCount(25);
    await captureEvolution(page, demo, [
      {
        minSteps: 20,
        slug: "02a-knight-early",
        caption: "Knight-move custom link table (early): non-local offsets forming bold islands.",
      },
      {
        minSteps: 130,
        slug: "02b-knight-mid",
        caption: "Knight-move custom link table (mid): interleaved boundaries sharpening.",
      },
      {
        minSteps: 280,
        slug: "02c-knight-late",
        caption: "Knight-move custom link table (late): intricate checkerboard-dithered sub-lattices.",
      },
    ]);
    await closeSettings(page, paced, 180);
  });

  await narrator.speakDuring(page, NARRATION.signedLevels, async () => {
    await loadPreset(page, "Signed level field (−6 … +6)", paced, 250);
    await applyDemoPatch(
      page,
      { stepsPerSecond: 90, maxStepsPerFrame: 12 },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await captureEvolution(page, demo, [
      {
        minSteps: 12,
        slug: "03a-signed-early",
        caption: "Signed level field (early): fine multi-tone blue and amber domains emerging.",
      },
      {
        minSteps: 70,
        slug: "03b-signed-mid",
        caption: "Signed level field (mid): domains coarsening smoothly with u-signal overlay.",
      },
      {
        minSteps: 200,
        slug: "03c-signed-late",
        caption: "Signed level field (late): sculptural bipolar equilibrium across -6 to +6 states.",
      },
    ]);
  });

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
