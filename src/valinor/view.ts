import { colorValinorNoteheads, type NoteheadPalette } from './noteheadColors';
import { prepareStemTargets, readStemOverrides, saveStemOverride, updateStemOverride, type StemChoice, type StemOverride } from './stemOverrides';
import type { Song } from '../midgard/song/types';
import { createChromaticStaves } from './chromaticStaff';
import { Publication, type EasyScoreCompositionSpec } from '../midgard/engine';
import { convertMusicXmlScoreToSong } from '../midgard/musicxml/convert';
import { interpretMusicXml } from '../midgard/musicxml/interpret';
import { loadMusicXmlText } from '../midgard/musicxml/mxl';

const STAFF_SIZE_MM = 6.5;

function renderScore(target: HTMLElement, song: Song, overrides: ReadonlyMap<string, StemOverride>): void {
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
  const chromatic = createChromaticStaves();
  let stemTargets: ReturnType<typeof prepareStemTargets>;
  const publication = new Publication({
    ...composition,
    // The staff encodes sounding pitch. Written spellings remain in the note keys.
    accidentals: 'literal',
    staves: composition.staves.map((staff) => ({
      ...staff,
      key: 'C',
      measures: staff.measures.map((measure) => ({ ...measure, key: 'C' })),
    })),
    system: { ...composition.system, spaceBetweenStaves: 7 },
    continuous: {
      ...continuous,
      spans,
      measureNumbers: true,
      verticalSpacing: 'profile',
      inkBounds: chromatic.inkBounds,
      minimumStaffDistance: chromatic.minimumStaffDistance,
    },
  }).render(target, {
    paper: 'A4',
    prepareScore: (score) => {
      chromatic.prepareScore(score);
      stemTargets = prepareStemTargets(score, overrides, STAFF_SIZE_MM);
    },
    staffSize: STAFF_SIZE_MM,
    title: song.header.title,
    subtitle: song.header.composer,
    pageNumbers: true,
  });
  for (const note of target.querySelectorAll<SVGGElement>('.vf-stavenote[data-vf-id]')) {
    const id = note.dataset.vfId?.replace(/^vf-/, '');
    const stem = id && stemTargets!.get(id);
    if (!stem) continue;
    note.dataset.stemTarget = stem.key;
    note.dataset.stemScope = stem.beamed ? 'Beam group' : 'Note';
  }
  for (const diagnostic of publication.diagnostics) console.warn('[Valinor engraving]', JSON.stringify(diagnostic));
}

export function mountValinorView(app: HTMLElement, savedEtude: Song | null): void {
  document.title = 'Valinor Sheet Music';
  const view = app.querySelector<HTMLElement>('#valinor')!;
  const pages = view.querySelector<HTMLElement>('.valinor-pages')!;
  const status = view.querySelector<HTMLElement>('[role="status"]')!;
  const input = view.querySelector<HTMLInputElement>('input')!;
  const palette = view.querySelector<HTMLSelectElement>('.valinor-palette select')!;
  function renderPages(song: Song, overrides: ReadonlyMap<string, StemOverride>): void {
    const next = document.createElement('div');
    renderScore(next, song, overrides);
    pages.replaceChildren(...next.childNodes);
    colorValinorNoteheads(pages, song, palette.value as NoteheadPalette);
  }
  const buttons = [...app.querySelectorAll<HTMLButtonElement>('[data-score-view-button]')];
  for (const button of buttons) {
    button.addEventListener('click', () => {
      app.dataset.scoreView = button.dataset.scoreViewButton;
      document.title = button.textContent?.trim() || 'Sheet Music';
      view.hidden = app.dataset.scoreView !== 'valinor';
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
    });
  }

  const edit = view.querySelector<HTMLButtonElement>('.valinor-edit-stems')!;
  const controls = view.querySelector<HTMLElement>('.valinor-stem-controls')!;
  const selection = controls.querySelector('span')!;
  const choices = [...controls.querySelectorAll<HTMLButtonElement>('[data-stem-choice]')];
  const separate = controls.querySelector<HTMLButtonElement>('[data-separate-beam]')!;
  let active: { song: Song; id: string; overrides: Map<string, StemOverride> } | undefined;
  let selected: string | undefined;
  let editing = false;
  let saving = false;
  let displayedScore: { song: Song; overrides: Map<string, StemOverride> } | undefined;

  palette.addEventListener('change', () => {
    if (!displayedScore) return;
    renderPages(displayedScore.song, displayedScore.overrides);
    updateEditor();
  });

  function updateEditor(): void {
    edit.disabled = !active || saving;
    palette.disabled = saving;
    edit.setAttribute('aria-pressed', String(editing));
    view.classList.toggle('valinor-stem-editing', editing);
    controls.hidden = !editing;
    let scope: string | undefined;
    for (const note of pages.querySelectorAll<SVGGElement>('[data-stem-target]')) {
      const picked = editing && note.dataset.stemTarget === selected;
      note.classList.toggle('valinor-stem-selected', picked);
      if (picked) scope = note.dataset.stemScope;
      if (editing) {
        note.setAttribute('tabindex', '0');
        note.setAttribute('role', 'button');
        note.setAttribute('aria-label', `Select stem for ${note.dataset.vfId?.replace(/^vf-/, '')}`);
        note.setAttribute('aria-pressed', String(picked));
      } else {
        for (const attr of ['tabindex', 'role', 'aria-label', 'aria-pressed']) note.removeAttribute(attr);
      }
    }
    selection.textContent = scope ?? 'Select a notehead';
    const current = selected ? active?.overrides.get(selected) : undefined;
    separate.disabled = scope !== 'Beam group' || saving;
    separate.setAttribute('aria-pressed', String(scope === 'Beam group' && !!current?.separate));
    for (const button of choices) {
      button.disabled = !scope || saving;
      button.setAttribute('aria-pressed', String(!!scope && (current?.direction ?? 'auto') === button.dataset.stemChoice));
    }
  }

  function selectNote(target: EventTarget | null): void {
    if (!editing || saving || !(target instanceof Element)) return;
    const note = target.closest<SVGGElement>('[data-stem-target]');
    if (!note) return;
    selected = note.dataset.stemTarget;
    updateEditor();
  }

  edit.addEventListener('click', () => {
    editing = !editing;
    if (!editing) selected = undefined;
    updateEditor();
  });
  pages.addEventListener('click', (event) => selectNote(event.target));
  pages.addEventListener('keydown', (event) => {
    if (editing && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      selectNote(event.target);
    }
  });
  for (const button of [...choices, separate]) {
    button.addEventListener('click', async () => {
      if (!active || !selected || saving) return;
      const score = active;
      const key = selected;
      const choice = button.dataset.stemChoice as StemChoice;
      const overrides = new Map(score.overrides);
      const patch: StemOverride = button === separate
        ? { separate: !score.overrides.get(key)?.separate }
        : { direction: choice === 'auto' ? undefined : choice };
      updateStemOverride(overrides, key, patch);
      saving = true;
      updateEditor();
      try {
        await saveStemOverride(score.id, key, patch);
        if (active !== score) return;
        score.overrides = overrides;
        renderPages(score.song, overrides);
        displayedScore = score;
        status.textContent = 'Beam or stem edit saved.';
      } catch (error) {
        console.error('[Valinor stem editor]', error);
        if (active === score) status.textContent = 'Could not save this edit.';
      } finally {
        saving = false;
        updateEditor();
      }
    });
  }

  let loadId = 0;
  async function load(read: () => Promise<ArrayBuffer>, failure: string, useSavedEtude = false): Promise<void> {
    const id = ++loadId;
    status.textContent = 'Loading score…';
    try {
      const bytes = new Uint8Array(await read());
      if (id !== loadId) return;
      const { xmlText } = await loadMusicXmlText(bytes);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(xmlText));
      const scoreId = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      const { song } = convertMusicXmlScoreToSong(interpretMusicXml(xmlText), { preview: false, songId: scoreId });
      if (useSavedEtude && savedEtude) {
        const saved = new Map(savedEtude.music.composition.fingerings?.map((row) => [`${row.noteId}:${row.headIndex}`, row]));
        for (const row of song.music.composition.fingerings ?? []) {
          const key = `${row.noteId}:${row.headIndex}`;
          saved.set(key, { ...saved.get(key), ...row });
        }
        song.music.composition.fingerings = [...saved.values()];
      }
      let overrides = new Map<string, StemOverride>();
      let storageAvailable = true;
      try {
        overrides = await readStemOverrides(scoreId);
      } catch (error) {
        storageAvailable = false;
        console.error('[Valinor stem editor]', error);
      }
      if (id !== loadId) return;
      renderPages(song, overrides);
      displayedScore = { song, overrides };
      active = storageAvailable ? { song, id: scoreId, overrides } : undefined;
      selected = undefined;
      editing = false;
      updateEditor();
      status.textContent = storageAvailable ? '' : 'Stem editing needs access to local browser storage.';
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
    }, 'Could not open the local purified Étude. You can select an MXL file above.', true);
  } else {
    status.textContent = 'Open a purified MXL to see it in Valinor.';
  }
}
