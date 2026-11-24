import { closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import spawn from 'cross-spawn';
import { schema, loadSpec } from './src/spec.mjs';
import { buildPage, exportFilm, filmFrame, imageStats, openPage, root, runFFmpeg, still, withBrowser } from './src/export.mjs';
import { cuts } from './src/timeline.mjs';

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    approve: { type: 'boolean' },
    demo: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
    preview: { type: 'boolean' },
    short: { type: 'boolean' },
    draft: { type: 'boolean' },
    vertical: { type: 'boolean' },
    dashboard: { type: 'boolean' },
    resume: { type: 'string' },
  },
});

function generate(folder, reference, round, previous) {
  const file = `model-${round}.json`;
  const logFile = path.join(folder, `codex-${round}.log`);
  const base = readFileSync(path.join(root, 'prompts', previous ? 'review.txt' : 'build.txt'), 'utf8');
  let prompt = base;
  if (previous) {
    const referenceDark = imageStats(path.join(folder, reference), previous.spec.referenceBox);
    const draftDark = imageStats(previous.still);
    if (referenceDark && draftDark !== null) {
      prompt += '\nApproximate draft-to-reference dark-pixel ratio: ' + (draftDark / referenceDark).toFixed(2)
        + '. Consider the visible density of mechanisms and dark materials when the background is light and the ratio is below 0.80.';
    }
    prompt += '\nPrevious geometry:\n' + readFileSync(previous.model, 'utf8');
  }
  const args = ['exec', '--skip-git-repo-check', '--sandbox', 'read-only',
    '--image', reference, '--output-schema', 'schema.json', '--output-last-message', file];
  if (previous) args.push('--image', path.basename(previous.still));
  args.push('-');
  const log = openSync(logFile, 'w');
  try {
    console.log(`Codex scene pass ${round} is running. Progress log: ${logFile}`);
    const result = spawn.sync(process.env.CUTAWAY_CODEX || 'codex', args,
      { cwd: folder, input: prompt, stdio: ['pipe', 'ignore', log], encoding: 'utf8', windowsHide: true });
    if (result.error?.code === 'ENOENT') throw new Error('Codex CLI is missing. Install it, then run codex login.');
    if (result.status !== 0 || !existsSync(path.join(folder, file))) {
      throw new Error(`Codex did not return a scene. Check your login and quota, then read ${logFile}`);
    }
  } finally {
    closeSync(log);
  }
  return path.join(folder, file);
}

const escape = value => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function reviewPage(folder, reference, versions) {
  const latest = versions.at(-1);
  const referenceShare = reference ? imageStats(path.join(folder, reference), latest.spec.referenceBox) : null;
  const currentShare = imageStats(latest.still);
  const ratio = referenceShare && currentShare !== null ? currentShare / referenceShare : null;
  const percent = share => share === null ? 'unavailable' : Math.round(share * 100) + '%';
  const stats = ratio === null ? 'Dark-pixel comparison unavailable for this image.'
    : `Dark pixels (approximate): reference ${percent(referenceShare)}, draft ${percent(currentShare)}, ratio ${ratio.toFixed(2)}. `
      + (ratio >= 0.8 ? 'Meets the 0.80 reference ratio.' : 'Below the article’s 0.80 reference ratio. Check dark materials and exposed mechanisms.');
  const views = [...(reference ? [['Reference', reference]] : []),
    ...versions.map(({ still: image }, index) => [`Draft ${index + 1}`, path.basename(image)])];
  const grades = latest.spec.previousDraftGrades;
  const features = latest.spec.checklist.map((item, index) => {
    const grade = grades[index];
    const evidence = grade ? ` <strong>${grade.verdict}</strong> — ${escape(grade.note)}` : '';
    return `<li>${escape(item)}${evidence}</li>`;
  }).join('');
  const output = path.join(folder, 'review.html');
  writeFileSync(output, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Review · ${escape(latest.spec.title)}</title>
<style>body{font:16px system-ui;margin:32px auto;padding:0 24px;max-width:1600px;color:#1c2924;background:#f2f5f3}h1{font-size:2rem}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:14px}figure{margin:0}img{width:100%;height:260px;object-fit:contain;background:#e2e6e4}figcaption{font-weight:600;padding:8px 0}li{padding:3px}a{color:#00543b}</style>
<h1>${escape(latest.spec.title)} · Still review</h1>
<section>${views.map(([title, file]) => `<figure><img src="${file}" alt=""><figcaption>${title}</figcaption></figure>`).join('')}</section>
<p>${stats}</p><h2>${grades.length ? 'Draft 1 compared with the reference' : 'Visual checklist'}</h2><ol>${features}</ol>
<p><a href="interactive.html">Open interactive model</a></p>
</html>`);
  return output;
}

function openReview(file) {
  const command = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const child = spawn(command, [file], { detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
}

async function main() {
  if (options.help) {
    console.log('Usage: node pipeline.mjs photo.jpg [--vertical] [--short] [--approve] [--draft] [--preview]');
    console.log('Run the built-in example with: node pipeline.mjs --demo --approve');
    console.log('Resume an existing scene: node pipeline.mjs --resume RUN_NAME --approve');
    return;
  }
  if (options.resume && (options.demo || positionals.length)) throw new Error('Resume one saved scene without a new image.');
  if (positionals.length !== Number(!options.demo && !options.resume)) throw new Error('Supply one image path, use --demo, or --resume RUN_NAME.');
  if (!options.approve && !options.preview && !process.stdin.isTTY) {
    throw new Error('Use an interactive terminal to review, --preview for stills only, or --approve to render automatically.');
  }
  const input = options.demo || options.resume ? null : path.resolve(positionals[0]);
  if (input && !existsSync(input)) throw new Error(`Image not found: ${input}`);
  runFFmpeg(['-version']);
  const runs = path.join(root, 'runs');
  mkdirSync(runs, { recursive: true });
  const name = input ? path.parse(input).name.replace(/[^a-z0-9_-]/gi, '-').slice(0, 40) : 'example';
  if (options.resume && !/^[a-zA-Z0-9_-]+$/.test(options.resume)) throw new Error('Invalid saved scene name.');
  const folder = options.resume ? path.join(runs, options.resume) : mkdtempSync(path.join(runs, `${name || 'image'}-`));
  const reference = input || options.resume && existsSync(path.join(folder, 'reference.png')) ? 'reference.png' : null;
  console.log(`Run folder: ${folder}`);
  if (input) {
    runFFmpeg(['-y', '-i', input, '-frames:v', '1', '-vf', "scale='min(1800,iw)':'min(1800,ih)':force_original_aspect_ratio=decrease", path.join(folder, reference)]);
    writeFileSync(path.join(folder, 'schema.json'), JSON.stringify(schema));
  }
  let model;
  if (options.resume) {
    model = path.join(folder, existsSync(path.join(folder, 'model-2.json')) ? 'model-2.json' : 'model-1.json');
    loadSpec(model);
  } else if (options.demo) {
    model = path.join(folder, 'model-1.json');
    copyFileSync(path.join(root, 'examples/jellyfish.json'), model);
  } else {
    model = generate(folder, reference, 1);
  }
  await withBrowser(async browser => {
    const versions = [];
    let page;
    for (let round = 1; round <= (input && !options.draft ? 2 : 1); round++) {
      if (round > 1) model = generate(folder, reference, round, versions.at(-1));
      const spec = loadSpec(model);
      page = await buildPage(spec, folder);
      const image = path.join(folder, options.resume && existsSync(path.join(folder, 'still-02.png')) ? 'still-02.png' : `still-0${round}.png`);
      if (!options.resume || !existsSync(image)) await still(browser, page, image);
      versions.push({ model, spec, still: image });
    }
    const review = reviewPage(folder, reference, versions);
    console.log(`Review: ${review}`);
    if (!options.approve && !options.dashboard) openReview(review);
    if (options.preview) return;
    if (!options.approve) {
      const terminal = createInterface({ input: process.stdin, output: process.stdout });
      let answer;
      try {
        answer = await terminal.question('Type Y to render this model, or press Enter to stop: ');
      } finally {
        terminal.close();
      }
      if (answer.trim().toLowerCase() !== 'y') return;
    }
    const [width, height] = options.vertical ? [1080, 1920] : [1920, 1080];
    const modes = options.short ? ['short'] : ['full', 'short'];
    const previews = await openPage(browser, page, 952, 536);
    try {
      for (const [index, t] of [0.6, 3.45, 8.25, cuts.full.explode + 1.15, cuts.full.assemble + 1].entries()) {
        await filmFrame(previews, t, 'full');
        await previews.screenshot({ path: path.join(folder, `beat-${index + 1}.png`) });
      }
    } finally {
      await previews.close();
    }
    for (const mode of modes) {
      const film = await exportFilm(browser, page, folder, mode, width, height);
      console.log(`Exported ${film}`);
      for (const suffix of ['video.mp4', 'score.pcm']) rmSync(path.join(folder, `.${mode}-${suffix}`));
    }
  });
  console.log(`Files saved in ${folder}`);
}

main().catch(error => {
  console.error('Cutaway: ' + error.message);
  process.exitCode = 1;
});
