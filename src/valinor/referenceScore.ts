import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const [etudeReferencePdf] = Object.values(import.meta.glob<string>(
  '../../reference/f-chopin-etude-in-e-major-op10-no3-tristesse.pdf',
  { eager: true, import: 'default', query: '?url' },
));

export async function mountEtudeReference(panel: HTMLElement): Promise<void> {
  if (!etudeReferencePdf) return;
  panel.hidden = false;
  panel.setAttribute('aria-busy', 'true');
  try {
    const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
    GlobalWorkerOptions.workerSrc = pdfWorker;
    const task = getDocument({ url: etudeReferencePdf });
    try {
      const pdf = await task.promise;
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `Original score, page ${number}`);
        await page.render({ canvas, viewport }).promise;
        panel.append(canvas);
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  } catch (error) {
    console.error('[Valinor reference score]', error);
    panel.textContent = 'Could not open the original score PDF.';
  } finally {
    panel.removeAttribute('aria-busy');
  }
}
