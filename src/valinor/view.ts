import { Publication, type EasyScoreCompositionSpec } from '../midgard/engine';
import { convertMusicXmlScoreToSong } from '../midgard/musicxml/convert';
import { interpretMusicXml } from '../midgard/musicxml/interpret';
import { loadMusicXmlText } from '../midgard/musicxml/mxl';

async function renderScore(target: HTMLElement, bytes: Uint8Array): Promise<void> {
  const { xmlText } = await loadMusicXmlText(bytes);
  const { song } = convertMusicXmlScoreToSong(interpretMusicXml(xmlText), {
    preview: false,
    songId: 'valinor-etude',
  });
  const composition = song.music.composition as EasyScoreCompositionSpec;
  const graceIds = new Set<string>();
  for (const stave of song.music.composition.staves) {
    for (const measure of stave.measures) {
      for (const voice of measure.voices) {
        if (typeof voice.notes === 'string') continue;
        for (const item of voice.notes) {
          if (typeof item !== 'object' || !('grace' in item)) continue;
          for (const grace of (item.grace as { notes: { id?: string }[] } | undefined)?.notes ?? []) {
            if (grace.id) graceIds.add(grace.id);
          }
        }
      }
    }
  }
  // The continuous engraver only accepts timed-note anchors. Grace groups still draw.
  const continuous = composition.continuous;
  const spans = continuous?.spans?.filter(({ from, to }) => !graceIds.has(from) && !graceIds.has(to));
  const publication = new Publication({
    ...composition,
    accidentals: 'key-aware',
    system: { ...composition.system, spaceBetweenStaves: 7 },
    continuous: { ...continuous, spans, measureNumbers: true },
  }).render(target, {
    paper: 'A4',
    staffSize: 6.5,
    title: song.header.title,
    subtitle: song.header.composer,
    pageNumbers: true,
  });
  for (const diagnostic of publication.diagnostics) console.warn('[Valinor engraving]', JSON.stringify(diagnostic));
}

export function mountValinorView(app: HTMLElement): void {
  document.title = 'Valinor Sheet Music';
  const view = app.querySelector<HTMLElement>('#valinor')!;
  const pages = view.querySelector<HTMLElement>('.valinor-pages')!;
  const status = view.querySelector<HTMLElement>('[role="status"]')!;
  const input = view.querySelector<HTMLInputElement>('input')!;
  const buttons = [...app.querySelectorAll<HTMLButtonElement>('[data-score-view-button]')];
  for (const button of buttons) {
    button.addEventListener('click', () => {
      app.dataset.scoreView = button.dataset.scoreViewButton;
      document.title = button.textContent?.trim() || 'Sheet Music';
      view.hidden = app.dataset.scoreView !== 'valinor';
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
    });
  }

  let loadId = 0;
  async function load(read: () => Promise<ArrayBuffer>, failure: string): Promise<void> {
    const id = ++loadId;
    status.textContent = 'Loading score…';
    try {
      const bytes = new Uint8Array(await read());
      if (id !== loadId) return;
      const next = document.createElement('div');
      await renderScore(next, bytes);
      if (id !== loadId) return;
      pages.replaceChildren(...next.childNodes);
      status.textContent = '';
    } catch (error) {
      if (id !== loadId) return;
      console.error('[Valinor]', error);
      status.textContent = failure;
    }
  }

  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void load(() => file.arrayBuffer(), 'Could not open this score in Valinor.');
    input.value = '';
  });
  if (import.meta.env.DEV) {
    void load(async () => {
      const response = await fetch('/__midgard_dev__/valinor-etude.mxl');
      if (!response.ok) throw new Error(`Étude request failed (${response.status})`);
      return response.arrayBuffer();
    }, 'Could not open the local purified Étude. You can select an MXL file above.');
  } else {
    status.textContent = 'Open a purified MXL to see it in Valinor.';
  }
}
