import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const referencePdfs = import.meta.glob<string>(
  '../../reference/{f-chopin-etude-in-e-major-op10-no3-tristesse,o-christmas-tree-vince-guaraldi,etude-no-4-in-c-minor-torrent-op-10-frederic-chopin}.pdf',
  { eager: true, import: 'default', query: '?url' },
);

export async function mountScoreReference(panel: HTMLElement, filename: string, signal: AbortSignal): Promise<void> {
  const url = referencePdfs[`../../reference/${filename}`];
  panel.replaceChildren();
  panel.scrollTop = 0;
  panel.hidden = !url;
  panel.removeAttribute('aria-busy');
  if (!url) return;
  panel.setAttribute('aria-busy', 'true');
  try {
    const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
    if (signal.aborted) return;
    GlobalWorkerOptions.workerSrc = pdfWorker;
    const task = getDocument({ url });
    try {
      const pdf = await task.promise;
      for (let number = 1; number <= pdf.numPages && !signal.aborted; number++) {
        const page = await pdf.getPage(number);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `Original score, page ${number}`);
        await page.render({ canvas, viewport }).promise;
        if (!signal.aborted) panel.append(canvas);
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  } catch (error) {
    if (signal.aborted) return;
    console.error('[Valinor reference score]', error);
    panel.textContent = 'Could not open the original score PDF.';
  } finally {
    if (!signal.aborted) panel.removeAttribute('aria-busy');
  }
}
