import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { cuts } from './timeline.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const ffmpeg = process.env.FFMPEG || 'ffmpeg';

export function runFFmpeg(args) {
  const result = spawnSync(ffmpeg, ['-loglevel', 'error', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.error) throw new Error('FFmpeg could not start. Set FFMPEG or add ffmpeg to PATH.', { cause: result.error });
  if (result.status !== 0) throw new Error('FFmpeg: ' + result.stderr.trim());
}

export async function buildPage(spec, folder) {
  const bundled = await build({
    entryPoints: [path.join(root, 'src/scene.mjs')],
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    define: { CUTS: JSON.stringify(cuts) },
    plugins: [{
      name: 'scene-spec',
      setup(builder) {
        builder.onResolve({ filter: /^scene-spec$/ }, args => ({ path: args.path, namespace: 'scene' }));
        builder.onLoad({ filter: /.*/, namespace: 'scene' }, () => ({ contents: JSON.stringify(spec), loader: 'json' }));
      },
    }],
  });
  const javascript = bundled.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const font = readFileSync(path.join(root, 'src/studio/inter.woff2')).toString('base64');
  const styles = `@font-face{font-family:Inter;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${font})}
  html,body{width:100%;height:100%;margin:0;background:#f8fbf9;overflow:hidden}
  #app{position:absolute;transform-origin:0 0} #gl{display:block;width:100%;height:100%}
  .vp .pill{pointer-events:auto;cursor:pointer;user-select:none}
  .vp .pill:focus-visible{outline:2px solid #0b7a43;outline-offset:3px}
  .vp[hidden]{display:none}`;
  const file = path.join(folder, 'interactive.html');
  writeFileSync(file, `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cutaway</title><style>${styles}</style>
<body><div id="app"></div>
<script>${javascript}</script></body></html>`);
  return file;
}

export async function withBrowser(work) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: process.env.CUTAWAY_SOFTWARE === '1'
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : [
        ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
        '--ignore-gpu-blocklist', '--enable-webgl', '--force-high-performance-gpu',
      ],
  });
  try {
    return await work(browser);
  } finally {
    await browser.close();
  }
}

export async function openPage(browser, file, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = pathToFileURL(file);
    url.searchParams.set('render', '1');
    if (process.env.CUTAWAY_SOFTWARE === '1') url.searchParams.set('preview-quality', '1');
    await page.goto(url.href);
    await page.waitForFunction(() => Boolean(window.cutaway), undefined, { timeout: 15000 })
      .catch(error => { throw new Error(errors.join('\n') || 'The scene could not start. Check Chromium and WebGL.', { cause: error }); });
    return page;
  } catch (error) {
    await page.close();
    throw error;
  }
}

export async function still(browser, file, output, width = 1200, height = 760) {
  const page = await openPage(browser, file, width, height);
  try {
    await page.screenshot({ path: output });
  } finally {
    await page.close();
  }
}

export async function filmFrame(page, time, cut) {
  await page.evaluate(([t, mode]) => window.cutaway.render(t, mode), [time, cut]);
}

export function imageStats(file, crop) {
  const size = 320;
  const result = spawnSync(ffmpeg, [
    '-loglevel', 'error', '-i', file, '-frames:v', '1', '-vf', `scale=${size}:${size}:flags=area`,
    '-threads', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
  ]);
  if (result.status !== 0 || result.stdout?.length !== size * size * 3) return null;
  const pixels = result.stdout;
  let box = crop;
  if (!box) {
    const background = [...pixels.subarray(0, 3)];
    let minX = size, minY = size, maxX = 0, maxY = 0;
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const i = (y * size + x) * 3;
        const chroma = Math.max(...background.map((value, channel) => Math.abs(value - pixels[i + channel])));
        if (chroma < 44) continue;
        minX = Math.min(x, minX);
        minY = Math.min(y, minY);
        maxX = Math.max(x + 1, maxX);
        maxY = Math.max(y + 1, maxY);
      }
    }
    if (maxX <= minX || maxY <= minY) return null;
    box = [minX, minY, maxX, maxY].map(value => value / size);
  }
  const [x0, y0, x1, y1] = box.map(value => Math.round(value * size));
  let dark = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * size + x) * 3;
      if (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2] < 80) dark++;
    }
  }
  return dark / ((x1 - x0) * (y1 - y0));
}

function buildScore(file, cut) {
  const sampleRate = 24000;
  const frames = Math.round(sampleRate * cut.duration);
  const samples = Buffer.allocUnsafe(frames * 2);
  const cues = [...cut.reveals.map(([time]) => time), cut.explode, cut.assemble, cut.exit];
  const tau = Math.PI * 2;
  for (let frame = 0; frame < frames; frame++) {
    const t = frame / sampleRate;
    const pulse = Math.sin(tau * 49 * t) * 0.07 + Math.sin(tau * 73.5 * t) * 0.055;
    const shimmer = Math.sin(tau * 196 * t + 1.35 * Math.sin(tau * 0.38 * t)) * 0.023;
    const bed = (pulse + shimmer) * (0.68 + 0.32 * Math.sin(tau * 0.52 * t)) * Math.min(t / 0.7, (cut.duration - t) / 0.65, 1);
    let accents = 0;
    for (const cue of cues) {
      const d = t - cue;
      if (d < 0 || d > 0.9) continue;
      accents += Math.sin(tau * (118 * d - 32 * d * d)) * 0.24 * Math.exp(-7.5 * d)
        + Math.sin(tau * 1240 * d) * 0.075 * Math.exp(-75 * d);
    }
    samples.writeInt16LE(Math.round((bed + accents) * 32767), frame * 2);
  }
  writeFileSync(file, samples);
  return sampleRate;
}

export async function exportFilm(browser, file, folder, mode, width, height, fps = 60) {
  const cut = cuts[mode];
  const scene = await openPage(browser, file, width, height);
  const target = path.join(folder, mode === 'full' ? 'full.mp4' : 'short.mp4');
  const silent = path.join(folder, `.${mode}-video.mp4`);
  const sound = path.join(folder, `.${mode}-score.pcm`);
  const ff = spawn(ffmpeg, ['-loglevel', 'error', '-y', '-threads', '2', '-f', 'image2pipe', '-framerate', String(fps),
    '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'fast', '-crf', '17',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', silent], { stdio: ['pipe', 'ignore', 'inherit'] });
  const encoded = once(ff, 'close');
  encoded.catch(() => {});
  ff.stdin.on('error', () => {});
  try {
    const frames = Math.round(cut.duration * fps);
    for (let frame = 0; frame < frames; frame++) {
      const t = frame / fps;
      await filmFrame(scene, t, mode);
      const image = await scene.screenshot({ type: 'jpeg', quality: 95, timeout: 30000 });
      await new Promise((resolve, reject) => {
        ff.stdin.write(image, error => error ? reject(error) : resolve());
      });
      if (frame % (fps * 3) === 0) console.log(`  ${mode}: ${frame}/${frames} frames`);
    }
    ff.stdin.end();
    const [code] = await encoded;
    if (code !== 0) throw new Error(`FFmpeg encoding failed (exit ${code}).`);
    const rate = buildScore(sound, cut);
    runFFmpeg(['-y', '-i', silent, '-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', sound,
      '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=7', '-shortest', '-movflags', '+faststart', target]);
    return target;
  } finally {
    if (ff.exitCode === null && ff.signalCode === null) ff.kill();
    await scene.close();
  }
}
