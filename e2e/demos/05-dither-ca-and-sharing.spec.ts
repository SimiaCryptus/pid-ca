import { test, expect } from "@playwright/test";
import {
  applyDemoPatch,
  captureEvolution,
  demoClick,
  ensurePlaying,
  installDemoCursor,
  loadPreset,
  setSectionExpanded,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  waitForRender,
  type EpisodeContext,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "In Dither-CA mode, cell states are discrete palette colors. Each cell runs a PID controller to steer its neighborhood's mean color toward a continuous target picture.",
  gameboy:
    "Load Game Boy sunrise to watch a four-green handheld palette approximate a warm radial gradient through self-organizing geometric dither patterns.",
  showTarget:
    "Toggle Show target in the Dither panel to overlay the underlying color field and compare it against the emergent pixel texture.",
  pico8:
    "Switch to PICO-8 rainbow with a radius-two neighborhood. Sixteen colors continuously weave across a horizontal gradient the palette cannot represent directly.",
  embedAndExport:
    "When you find a configuration you like, expand Embed widget or click Export JSON to copy a zero-build HTML snippet or shareable configuration.",
  closing:
    "That wraps up the PID-CA demo series — from feedback damping and morphogenesis to excitable membranes and self-organizing dithering.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "05-dither-ca-and-sharing",
    title: "Episode 5 — Dither-CA, Colour Palettes & Embedding",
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

test("Episode 5: Dither-CA colour regulation and embeddable widgets", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 5",
    title: "Dither-CA, Colour Palettes & Embedding",
    subtitle:
      "Self-organizing colour dithering with Game Boy and PICO-8 palettes, plus zero-build widget embedding.",
    commands: ["Game Boy Dither", "PICO-8 Radius 2", "Embed Widget"],
  });

  await page.goto(appUrl);
  await expect(page.locator("#grid-canvas")).toBeVisible();
  await waitForRender(page);

  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.gameboy, async () => {
    await loadPreset(page, "Dither-CA — Game Boy sunrise (radial)", paced, 250);
    await applyDemoPatch(
      page,
      { overlay: "none", stepsPerSecond: 80, maxStepsPerFrame: 12 },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await expect(page.locator("#status")).toContainText("grid mean");
    await captureEvolution(page, demo, [
      {
        minSteps: 5,
        slug: "01a-dither-gameboy-early",
        caption: "Game Boy Dither-CA (early): posterized radial bands breaking into dither noise.",
      },
      {
        minSteps: 40,
        slug: "01b-dither-gameboy-mid",
        caption: "Game Boy Dither-CA (mid): stippled transitional halos smoothing the radial gradient.",
      },
      {
        minSteps: 140,
        slug: "01c-dither-gameboy-late",
        caption: "Game Boy Dither-CA (late): crisp geometric 4-color dither labyrinth.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.showTarget, async () => {
    await setSectionExpanded(page, "Dither (colour target)", true, paced);
    const ditherSection = page
      .locator("#panel section.group")
      .filter({ has: page.locator("h2", { hasText: "Dither (colour target)" }) })
      .first();
    const showBtn = ditherSection.getByRole("button", { name: "Show target" });
    await demoClick(page, showBtn, paced, 400);
    await waitForRender(page);
  });
  await demo.capture(
    page,
    "02-dither-target-overlay",
    "Target colour field overlay comparing the continuous gradient with the dithered lattice.",
  );

  await narrator.speakDuring(page, NARRATION.pico8, async () => {
    await loadPreset(
      page,
      "Dither-CA — PICO-8 rainbow, radius 2",
      paced,
      250,
    );
    await applyDemoPatch(
      page,
      { overlay: "none", stepsPerSecond: 80, maxStepsPerFrame: 12 },
      { reset: true },
    );
    await ensurePlaying(page, paced);
    await captureEvolution(page, demo, [
      {
        minSteps: 5,
        slug: "03a-dither-pico8-early",
        caption: "PICO-8 Dither-CA (early): random 16-color confetti sorting along the rainbow target.",
      },
      {
        minSteps: 40,
        slug: "03b-dither-pico8-mid",
        caption: "PICO-8 Dither-CA (mid): 5x5 radius-2 neighborhoods weaving smooth tonal bands.",
      },
      {
        minSteps: 140,
        slug: "03c-dither-pico8-late",
        caption: "PICO-8 Dither-CA (late): intricate woven 16-color gradient dither.",
      },
    ]);
  });

  await narrator.speakDuring(page, NARRATION.embedAndExport, async () => {
    await setSectionExpanded(page, "Embed widget", true, paced);
    const embedSection = page
      .locator("#panel section.group")
      .filter({ has: page.locator("h2", { hasText: "Embed widget" }) })
      .first();
    await expect(embedSection.locator("textarea")).toHaveValue(/data-pidca/);
    await setSectionExpanded(page, "Presets & sharing", true, paced);
    const presetSection = page
      .locator("#panel section.group")
      .filter({ has: page.locator("h2", { hasText: "Presets & sharing" }) })
      .first();
    await demoClick(
      page,
      presetSection.getByRole("button", { name: "Export JSON" }),
      paced,
      250,
    );
    await expect(presetSection.locator("textarea")).toHaveValue(/"mode": "dither"/);
  });
  await demo.capture(
    page,
    "04-embed-and-export",
    "Exported JSON configuration and zero-build copy-pasteable embed widget snippet.",
  );

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
