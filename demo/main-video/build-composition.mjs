import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

const PROJECT_DIR = import.meta.dirname;
const DEMO_DIR = path.resolve(PROJECT_DIR, '..');
const SERIES_DIR = path.join(DEMO_DIR, 'series');
const ASSETS_CLIPS_DIR = path.join(PROJECT_DIR, 'assets', 'clips');

const config = JSON.parse(readFileSync(path.join(PROJECT_DIR, 'trailer.config.json'), 'utf8'));

const W = config.width ?? 1920;
const H = config.height ?? 1080;
const defaults = {
  trimMode: 'gameplay',
  maxDurationSec: 15,
  playbackRate: 1.0,
  hasAudio: true,
  showChapterBanner: true,
  chapterBannerDurationSec: 3.0,
  showCallouts: true,
  maxCalloutsPerClip: 2,
  ...config.defaults,
};

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeHtmlEntities(s) {
  return String(s ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–');
}

function escapeAttrJson(obj) {
  return escapeHtml(JSON.stringify(obj));
}

function readJsonIfExists(filePath) {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function probeVideoDurationSec(videoPath) {
  try {
    const out = execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        videoPath,
      ],
      { encoding: 'utf8' }
    ).trim();
    const val = Number.parseFloat(out);
    return Number.isFinite(val) && val > 0 ? val : 15;
  } catch {
    return 15;
  }
}

function readTitleFromIndexHtml(epDir) {
  const htmlPath = path.join(epDir, 'index.html');
  if (!existsSync(htmlPath)) return null;
  try {
    const html = readFileSync(htmlPath, 'utf8');
    const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
    if (titleMatch && titleMatch[1].trim()) {
      return decodeHtmlEntities(titleMatch[1].trim());
    }
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match && h1Match[1].trim()) {
      return decodeHtmlEntities(h1Match[1].replace(/<[^>]+>/g, '').trim());
    }
  } catch {
    // ignore
  }
  return null;
}

function parseVttTimestamp(ts) {
  const parts = ts.trim().split(':');
  if (parts.length === 3) {
    return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
  }
  if (parts.length === 2) {
    return Number(parts[0]) * 60 + Number(parts[1]);
  }
  return Number(parts[0]) || 0;
}

function parseVttCues(vttPath) {
  if (!existsSync(vttPath)) return [];
  try {
    const raw = readFileSync(vttPath, 'utf8').replace(/\r\n/g, '\n');
    const blocks = raw.split(/\n{2,}/);
    const cues = [];
    for (const block of blocks) {
      const lines = block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const timingIdx = lines.findIndex((l) => l.includes('-->'));
      if (timingIdx === -1) continue;
      const [startRaw, endRaw] = lines[timingIdx].split('-->');
      const startSec = parseVttTimestamp(startRaw);
      const endSec = parseVttTimestamp(endRaw.split(/\s+/)[0]);
      const text = lines.slice(timingIdx + 1).join(' ');
      if (Number.isFinite(startSec) && Number.isFinite(endSec) && endSec > startSec) {
        cues.push({ startSec, endSec, text });
      }
    }
    return cues;
  } catch {
    return [];
  }
}

/**
 * Maps a normalized [0..1] point from a source video's viewport into the
 * destination 1920x1080 canvas when the video is displayed with
 * `object-fit: contain`.
 */
function mapContainPoint(srcViewport, normX, normY) {
  const srcW = srcViewport?.width || 1440;
  const srcH = srcViewport?.height || 1000;
  const scale = Math.min(W / srcW, H / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const offsetX = (W - drawW) / 2;
  const offsetY = (H - drawH) / 2;
  return {
    x: Math.round(offsetX + normX * drawW),
    y: Math.round(offsetY + normY * drawH),
  };
}

function syncClipAsset(slug, sourceVideoPath) {
  mkdirSync(ASSETS_CLIPS_DIR, { recursive: true });
  const destPath = path.join(ASSETS_CLIPS_DIR, `${slug}.mp4`);
  const needsCopy =
    !existsSync(destPath) ||
    statSync(sourceVideoPath).mtimeMs > statSync(destPath).mtimeMs ||
    statSync(sourceVideoPath).size !== statSync(destPath).size;
  if (needsCopy) {
    copyFileSync(sourceVideoPath, destPath);
  }
  return `assets/clips/${slug}.mp4`;
}

/**
 * Instantiates a reusable scene template into `compositions/generated/<id>.html`
 * with matching `data-composition-id` and `window.__timelines["<id>"]` so every
 * HyperFrames host, scene root, and timeline key match exactly.
 */
function writeInstancedScene(templateFile, instanceId, templateId, replacements = {}) {
  const genDir = path.join(PROJECT_DIR, 'compositions', 'generated');
  mkdirSync(genDir, { recursive: true });
  const raw = readFileSync(path.join(PROJECT_DIR, 'compositions', templateFile), 'utf8');
  let instanced = raw
    .replaceAll(`data-composition-id="${templateId}"`, `data-composition-id="${instanceId}"`)
    .replaceAll(`window.__timelines["${templateId}"]`, `window.__timelines["${instanceId}"]`)
    .replaceAll(`window.__timelines['${templateId}']`, `window.__timelines["${instanceId}"]`);
  for (const [token, value] of Object.entries(replacements)) {
    instanced = instanced.replaceAll(token, escapeHtml(value));
  }
  writeFileSync(path.join(genDir, `${instanceId}.html`), instanced, 'utf8');
  return `compositions/generated/${instanceId}.html`;
}

function discoverSeriesEpisodes() {
  const seriesManifest = readJsonIfExists(path.join(SERIES_DIR, 'series.json'));
  if (seriesManifest && Array.isArray(seriesManifest.episodes)) {
    return seriesManifest.episodes
      .filter((ep) => ep.hasVideo || existsSync(path.join(SERIES_DIR, ep.slug, 'video.mp4')))
      .map((ep) => ({ slug: ep.slug, label: ep.title }));
  }

  if (!existsSync(SERIES_DIR)) {
    return [];
  }

  return readdirSync(SERIES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .filter((slug) => existsSync(path.join(SERIES_DIR, slug, 'video.mp4')))
    .map((slug) => ({
      slug,
      label: readTitleFromIndexHtml(path.join(SERIES_DIR, slug)) ?? slug,
    }));
}

// 1. Discover episodes from series.json or demo/series/*/video.mp4
const discoveredEpisodes = discoverSeriesEpisodes();
const requestedClips =
  config.clips === 'auto' || !Array.isArray(config.clips) ? discoveredEpisodes : config.clips;

if (requestedClips.length === 0) {
  throw new Error(
    "No recorded episode videos found under demo/series/. Run 'npm run demo:series' first."
  );
}

// 2. Build timeline layout from each episode's timeline.json, episode.json, or video.vtt + ffprobe
const introDur = round3(config.intro?.durationSec ?? 3.2);
const outroDur = round3(config.outro?.durationSec ?? 3.8);

let cursor = introDur;
const videoTags = [];
const bannerTags = [];
const calloutTags = [];
let zVideo = 10;
let zBanner = 30;
let zCallout = 50;

requestedClips.forEach((clipSpec, idx) => {
  const epDir = path.join(SERIES_DIR, clipSpec.slug);
  const srcVideo = path.join(epDir, 'video.mp4');
  if (!existsSync(srcVideo)) {
    console.warn(`[main-video] Skipping ${clipSpec.slug}: missing video.mp4`);
    return;
  }

  const timeline = readJsonIfExists(path.join(epDir, 'timeline.json'));
  const episode = readJsonIfExists(path.join(epDir, 'episode.json'));
  const vttCues = parseVttCues(path.join(epDir, 'video.vtt'));
  const assetSrc = syncClipAsset(clipSpec.slug, srcVideo);

  const trimMode = clipSpec.trimMode ?? defaults.trimMode;
  const playbackRate = clipSpec.playbackRate ?? defaults.playbackRate;
  const hasAudio = clipSpec.hasAudio ?? defaults.hasAudio;

  // Determine total source duration
  const totalSrcSec =
    timeline?.video?.durationMs != null
      ? timeline.video.durationMs / 1000
      : episode?.video?.durationSec != null
        ? episode.video.durationSec
        : probeVideoDurationSec(srcVideo);

  let mediaStartSec = 0;
  let mediaEndSec = totalSrcSec;

  // Strip per-episode intro/outro splash cards automatically in gameplay trimMode
  if (trimMode === 'gameplay') {
    if (timeline?.segments?.gameplay) {
      mediaStartSec = timeline.segments.gameplay.startMs / 1000;
      mediaEndSec = timeline.segments.gameplay.endMs / 1000;
    } else if (vttCues.length > 0) {
      mediaStartSec = Math.max(0, vttCues[0].startSec - 0.15);
      mediaEndSec = Math.min(totalSrcSec, vttCues[vttCues.length - 1].endSec + 0.35);
    }
  }

  // Support explicit cue-aligned highlight windows (startSec/endSec) or offsetSec
  const hasExplicitEnd = typeof clipSpec.endSec === 'number';
  if (typeof clipSpec.startSec === 'number') {
    mediaStartSec = Math.max(0, Math.min(totalSrcSec - 0.5, clipSpec.startSec));
  } else if (typeof clipSpec.offsetSec === 'number' && clipSpec.offsetSec > 0) {
    mediaStartSec = Math.min(mediaEndSec - 0.5, mediaStartSec + clipSpec.offsetSec);
  }

  if (hasExplicitEnd) {
    mediaEndSec = Math.max(mediaStartSec + 0.5, Math.min(totalSrcSec, clipSpec.endSec));
  }

  const availableSrcSec = Math.max(0.5, mediaEndSec - mediaStartSec);
  const maxDur =
    clipSpec.maxDurationSec !== undefined
      ? clipSpec.maxDurationSec
      : hasExplicitEnd
        ? 0
        : defaults.maxDurationSec;
  const rawClipDurSec = availableSrcSec / playbackRate;
  const clipDurSec = round3(maxDur > 0 ? Math.min(rawClipDurSec, maxDur) : rawClipDurSec);
  const clipStartSec = round3(cursor);
  const clipId = `clip-${idx + 1}`;
  const audioAttrs = hasAudio ? `playsinline data-has-audio="true"` : `muted playsinline`;

  videoTags.push(
    `      <video id="${clipId}" class="clip" src="${escapeHtml(assetSrc)}" data-start="${clipStartSec}" data-duration="${clipDurSec}" data-media-start="${round3(mediaStartSec)}" data-playback-rate="${playbackRate}" data-track-index="1" ${audioAttrs} style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;object-fit:contain;z-index:${zVideo++};"></video>`
  );

  // Chapter lower-third banner
  const showBanner = clipSpec.showChapterBanner ?? defaults.showChapterBanner;
  const bannerDur = round3(
    Math.min(
      clipDurSec - 0.2,
      clipSpec.chapterBannerDurationSec ?? defaults.chapterBannerDurationSec
    )
  );
  if (showBanner && bannerDur >= 1.2) {
    const bannerId = `banner-${idx + 1}`;
    const label =
      clipSpec.label ?? episode?.title ?? readTitleFromIndexHtml(epDir) ?? clipSpec.slug;
    const numStr = String(idx + 1).padStart(2, '0');
    const vars = {
      eyebrow: `${numStr} · ${config.projectName}`,
      title: label.replace(/^Episode\s+\d+\s*[—:-]\s*/i, ''),
    };
    const bannerSrc = writeInstancedScene('chapter-banner.html', bannerId, 'chapter-banner', {
      __EYEBROW__: vars.eyebrow,
      __TITLE__: vars.title,
    });
    bannerTags.push(
      `      <div id="${bannerId}" class="clip" data-composition-id="${bannerId}" data-composition-src="${bannerSrc}" data-variable-values="${escapeAttrJson(vars)}" data-start="${round3(clipStartSec + 0.15)}" data-duration="${bannerDur}" data-track-index="2" data-track-kind="graphics" data-width="${W}" data-height="${H}" style="position:absolute;inset:0;z-index:${zBanner++};"></div>`
    );
  }

  // Interaction callout overlays driven by timeline.json click/marker events (when available)
  const showCallouts = clipSpec.showCallouts ?? defaults.showCallouts;
  const maxCallouts = clipSpec.maxCalloutsPerClip ?? defaults.maxCalloutsPerClip;
  if (showCallouts && maxCallouts > 0 && Array.isArray(timeline?.events)) {
    const windowStartMs = mediaStartSec * 1000;
    const windowEndMs = windowStartMs + clipDurSec * playbackRate * 1000;
    const candidates = timeline.events
      .filter(
        (ev) =>
          (ev.kind === 'click' || ev.kind === 'marker') &&
          ev.point &&
          ev.startMs >= windowStartMs + 400 &&
          ev.startMs <= windowEndMs - 900
      )
      .slice(0, maxCallouts);

    candidates.forEach((ev, cIdx) => {
      const localSec = (ev.startMs - windowStartMs) / 1000 / playbackRate;
      const absStart = round3(clipStartSec + localSec);
      const dur = round3(Math.min(1.1, clipStartSec + clipDurSec - absStart));
      if (dur < 0.4) return;
      const mapped = mapContainPoint(timeline.viewport, ev.point.normX, ev.point.normY);
      const fxId = `fx-${idx + 1}-${cIdx + 1}`;
      const fxVars = {
        x: mapped.x,
        y: mapped.y,
        label: ev.target?.text || ev.label || '',
      };
      const fxSrc = writeInstancedScene('fx-overlay.html', fxId, 'fx-overlay');
      calloutTags.push(
        `      <div id="${fxId}" class="clip" data-composition-id="${fxId}" data-composition-src="${fxSrc}" data-variable-values="${escapeAttrJson(fxVars)}" data-start="${absStart}" data-duration="${dur}" data-track-index="3" data-track-kind="graphics" data-width="${W}" data-height="${H}" style="position:absolute;inset:0;z-index:${zCallout++};"></div>`
      );
    });
  }

  cursor = round3(cursor + clipDurSec);
});

const outroStart = round3(cursor);
const totalDuration = round3(outroStart + outroDur);

const t = config.theme ?? {};
const rootVars = [
  { id: 'bgCanvas', type: 'color', label: 'Canvas', default: t.canvas ?? '#0b0f14' },
  { id: 'bgSurface', type: 'color', label: 'Surface', default: t.surface ?? '#121821' },
  { id: 'brandColor', type: 'color', label: 'Brand', default: t.brand ?? '#4ec9b0' },
  { id: 'accentColor', type: 'color', label: 'Accent', default: t.accent ?? '#f0a24a' },
  { id: 'textColor', type: 'color', label: 'Text', default: t.text ?? '#d8e2ef' },
  { id: 'textMuted', type: 'color', label: 'Muted', default: t.textMuted ?? '#8b9ab0' },
];

const indexHtml = `<!DOCTYPE html>
<html lang="en" data-composition-variables='${JSON.stringify(rootVars)}'>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(config.projectName)} — Main Demo Video</title>
  <script src="assets/gsap.min.js"></script>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: var(--bgCanvas, #0b0f14); overflow: hidden; }
    #root { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; }
    .backdrop { position: absolute; inset: 0; background: var(--bgCanvas, #0b0f14); z-index: 0; }
  </style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="${totalDuration}" data-width="${W}" data-height="${H}">
    <div class="backdrop"></div>
    <div id="intro" class="clip" data-composition-id="intro" data-composition-src="compositions/intro.html" data-variable-values="${escapeAttrJson(config.intro ?? {})}" data-start="0" data-duration="${introDur}" data-track-index="1" data-track-kind="graphics" data-width="${W}" data-height="${H}" style="position:absolute;inset:0;z-index:20;"></div>
${videoTags.join('\n')}
${bannerTags.join('\n')}
${calloutTags.length > 0 ? calloutTags.join('\n') + '\n' : ''}    <div id="outro" class="clip" data-composition-id="outro" data-composition-src="compositions/outro.html" data-variable-values="${escapeAttrJson(config.outro ?? {})}" data-start="${outroStart}" data-duration="${outroDur}" data-track-index="1" data-track-kind="graphics" data-width="${W}" data-height="${H}" style="position:absolute;inset:0;z-index:80;"></div>
  </div>
  <script>
    window.__timelines = window.__timelines || {};
    window.__timelines["main"] = gsap.timeline({ paused: true });
  </script>
</body>
</html>
`;

writeFileSync(path.join(PROJECT_DIR, 'index.html'), indexHtml, 'utf8');
console.log(
  `[main-video] Generated index.html (${videoTags.length} clip(s), ${calloutTags.length} callout(s), total ${totalDuration}s)`
);
