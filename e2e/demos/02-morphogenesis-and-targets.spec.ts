import { test, expect } from "@playwright/test";
import {
  applyDemoPatch,
  captureEvolution,
  demoClick,
  demoDragCanvas,
  demoType,
  ensurePaused,
  ensurePlaying,
  installDemoCursor,
  loadPreset,
  setSectionExpanded,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  waitForRender,
  waitForSteps,
  type EpisodeContext,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Because every cell tracks a local target T of c, you can sculpt living patterns by shaping the setpoint field across space.",
  radial:
    "In Programmable morphogenesis, a radial target field demands a dense core and a sparse rim, guiding growth outward into rich layered structures.",
  textField:
    "Target mode can even rasterize multi-line text directly into the setpoint field. Random noise quickly self-organizes to spell out PID CA.",
  editText:
    "Update the text box in the Target section and the automaton immediately reshapes its density to match the new glyphs.",
  selfHealing:
    "Finally, load Self-healing texture and shift-drag across the canvas to erase a scar. Local PID feedback rapidly regrows the damaged region.",
  closing:
    "Spatial targets and interactive painting turn a simple local controller into a programmable, self-repairing medium.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "02-morphogenesis-and-targets",
    title: "Episode 2 — Programmable Morphogenesis & Target Fields",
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

test("Episode 2: Programmable morphogenesis, text targets, and self-healing", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 2",
    title: "Programmable Morphogenesis & Target Fields",
    subtitle:
      "Shape living textures with radial targets, auto-fitted text fields, and interactive self-healing damage repair.",
    commands: ["Radial T(c)", "Text Field", "Self-Healing Paint"],
  });

  await page.goto(appUrl);
  await expect(page.locator("#grid-canvas")).toBeVisible();
  await waitForRender(page);

  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.radial, async () => {
    await loadPreset(
      page,
      "Programmable morphogenesis (radial T)",
      paced,
      250,
    );
    await applyDemoPatch(
      page,
      { stepsPerSecond: 100, maxStepsPerFrame: 16 },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await captureEvolution(page, demo, [
      {
        minSteps: 80,
        slug: "01a-radial-early",
        caption: "Radial morphogenesis (early): dense core nucleating inside the radial target field.",
      },
      {
        minSteps: 160,
        slug: "01b-radial-mid",
        caption: "Radial morphogenesis (mid): multi-lobed core blossoming with error overlay.",
      },
      {
        minSteps: 260,
        slug: "01c-radial-late",
        caption: "Radial morphogenesis (late): sculpted dense core and balanced outer structure.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.textField, async () => {
    await loadPreset(
      page,
      "Text target field (auto-fit, multi-line)",
      paced,
      250,
    );
    await applyDemoPatch(
      page,
      { stepsPerSecond: 90, maxStepsPerFrame: 12 },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await captureEvolution(page, demo, [
      {
        minSteps: 10,
        slug: "02a-text-pidca-early",
        caption: "Text target field (early): random noise beginning to align with 'PID CA'.",
      },
      {
        minSteps: 50,
        slug: "02b-text-pidca-mid",
        caption: "Text target field (mid): 'PID CA' glyphs sharpening as background clears.",
      },
      {
        minSteps: 120,
        slug: "02c-text-pidca-late",
        caption: "Text target field (late): crisp self-organized 'PID CA' letterforms.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.editText, async () => {
    await setSectionExpanded(page, "Target", true, paced);
    const textInput = page.locator("#ctl-textFieldText");
    await expect(textInput).toBeVisible();
    await demoType(page, textInput, "MATH", paced, 250);
    await textInput.dispatchEvent("change");
    const targetSection = page
      .locator("#panel section.group")
      .filter({ has: page.locator("h2", { hasText: /^Target$/ }) })
      .first();
    await demoClick(
      page,
      targetSection.getByRole("button", { name: "Re-render text" }),
      paced,
      200,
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
        minSteps: baseStep + 15,
        slug: "03a-text-math-early",
        caption: "Live-edited text target (early): automaton beginning to reshape toward 'MATH'.",
      },
      {
        minSteps: baseStep + 55,
        slug: "03b-text-math-mid",
        caption: "Live-edited text target (mid): 'MATH' emerging while old glyphs dissolve.",
      },
      {
        minSteps: baseStep + 120,
        slug: "03c-text-math-late",
        caption: "Live-edited text target (late): fully converged 'MATH' letterforms.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.selfHealing, async () => {
    await loadPreset(
      page,
      "Self-healing texture (paint to damage)",
      paced,
      250,
    );
    await applyDemoPatch(
      page,
      {
        targetMode: "constant",
        overlay: "none",
        paintLayer: "state",
        target: 3.5,
        kp: 0.55,
        ki: 0.18,
        kd: 0.25,
        integralMin: -6,
        integralMax: 6,
        initialDensity: 0.45,
        brushSize: 9,
        stepsPerSecond: 90,
        maxStepsPerFrame: 12,
      },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await waitForSteps(page, 120);
    await demo.capture(
      page,
      "04a-self-healing-intact",
      "Self-healing labyrinth texture fully formed before damage.",
    );

    await ensurePaused(page, paced, 100);
    await demoDragCanvas(page, 0.22, 0.28, 0.78, 0.72, paced, {
      shift: true,
      pauseAfterMs: 120,
    });
    await demoDragCanvas(page, 0.22, 0.72, 0.78, 0.28, paced, {
      shift: true,
      pauseAfterMs: 120,
    });
    await waitForRender(page);
    await demo.capture(
      page,
      "04b-self-healing-damaged",
      "Self-healing texture immediately after erasing a cross-shaped scar.",
    );

    await ensurePlaying(page, paced, 100);
    const postScarStep = await page.evaluate(
      () =>
        (
          window as unknown as {
            PIDCA?: { simulation?: { stats?: { step?: number } } };
          }
        ).PIDCA?.simulation?.stats?.step ?? 0,
    );
    await captureEvolution(page, demo, [
      {
        minSteps: postScarStep + 45,
        slug: "04c-self-healing-mid",
        caption: "Self-healing texture (mid-repair): wavefronts growing back across the scar.",
      },
      {
        minSteps: postScarStep + 140,
        slug: "04d-self-healing-repaired",
        caption: "Self-healing texture (repaired): damaged region regenerated by local PID feedback.",
      },
    ]);
  });

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
