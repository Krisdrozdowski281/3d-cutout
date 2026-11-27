import {referenceSamples, referencePrompt} from './reference-samples.mjs';

export function connectReferenceTools({onSelect}) {
  const gallery = document.querySelector('#sample-dialog');
  const grid = document.querySelector('#sample-grid');
  const filter = document.querySelector('#sample-filter');
  const error = document.querySelector('#sample-error');
  const promptDialog = document.querySelector('#prompt-dialog');
  const prompt = document.querySelector('#reference-template');
  const copyStatus = document.querySelector('#copy-status');
  let loading = false;
  let gallerySession = 0;

  const categories = [...new Set(referenceSamples.map(sample => sample.category))];
  for (const category of categories) filter.add(new Option(category, category));

  function showSamples() {
    const visible = referenceSamples.filter(sample => !filter.value || sample.category === filter.value);
    grid.replaceChildren(...visible.map(sample => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sample-card';
      button.dataset.sample = sample.id;
      button.setAttribute('aria-label', `Use ${sample.title}`);
      const image = document.createElement('img');
      image.src = `/samples/${sample.id}.webp`;
      image.loading = 'lazy';
      image.alt = '';
      const title = document.createElement('strong');
      title.textContent = sample.title;
      const view = document.createElement('span');
      view.textContent = sample.view;
      button.append(image, title, view);
      button.addEventListener('click', () => chooseSample(sample));
      return button;
    }));
    document.querySelector('#sample-count').textContent = `${visible.length} of ${referenceSamples.length} images`;
  }

  async function chooseSample(sample) {
    if (loading) return;
    loading = true;
    const session = gallerySession;
    grid.setAttribute('aria-busy', 'true');
    error.textContent = '';
    try {
      const response = await fetch(`/samples/${sample.id}.webp`);
      if (!response.ok) throw Error('Sample unavailable');
      const blob = await response.blob();
      if (!gallery.open || session !== gallerySession) return;
      const file = new File([blob], `${sample.id}.webp`, {type: blob.type});
      const selected = await onSelect(file, sample.title);
      if (selected && gallery.open && session === gallerySession) gallery.close();
      else if (gallery.open) error.textContent = 'The reference could not be selected. Try again once the studio is idle.';
    } catch {
      if (gallery.open && session === gallerySession) error.textContent = 'This image could not load. Try another sample or reopen the gallery.';
    } finally {
      loading = false;
      grid.removeAttribute('aria-busy');
    }
  }

  document.querySelector('#browse-samples').addEventListener('click', () => {
    gallerySession += 1;
    error.textContent = '';
    filter.value = '';
    showSamples();
    gallery.showModal();
  });
  filter.addEventListener('change', showSamples);

  prompt.value = referencePrompt;
  document.querySelector('#open-reference-prompt').addEventListener('click', () => {
    copyStatus.textContent = '';
    promptDialog.showModal();
  });
  document.querySelector('#copy-reference-prompt').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(prompt.value);
      copyStatus.textContent = 'Prompt copied.';
    } catch {
      prompt.focus();
      prompt.select();
      copyStatus.textContent = 'Prompt selected. Press Ctrl+C to copy.';
    }
  });
}
