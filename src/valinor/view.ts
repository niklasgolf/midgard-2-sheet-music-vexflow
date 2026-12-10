import { mountEtudeReference } from './referenceScore';
import { ETUDE_PLAYING_VERSION_EDITS } from '../midgard/dev/etudePlayingVersion';
import { addedHeads, octaveRangeEdits, omittedHeads, prepareAddedHeads, prepareOctaveChanges, prepareOmittedInk } from './playingVersion';
import { applyEtudeConfirmedFingerings } from '../midgard/dev/etudeFingeringMatch';
import { resolveMidgardGraceOverrides } from '../midgard/specialStaff/playingCopy';
import { prepareValinorTieArrivals, valinorTieArrivals, VALINOR_TIE_APPEARANCE } from './ties';
import { mountTitleSpaceControl, TITLE_SPACE_DEFAULT, type TitleSpaceBlocks } from '../midgard/ui/titleSpaceControl';
import { prepareTrueTime } from './trueTime';
import { colorValinorNoteheads, valinorNoteheadInkPadding, type NoteheadPalette } from './noteheadColors';
import { prepareStemTargets, readStemOverrides, saveStemOverride, updateStemOverride, type StemChoice, type StemOverride } from './stemOverrides';
import type { Song } from '../midgard/song/types';
import { createChromaticStaves } from './chromaticStaff';
import { GraceNoteGroup, isStaveNote, Modifier, Publication, type EasyScoreComposition, type EasyScoreCompositionSpec } from '../midgard/engine';
import { convertMusicXmlScoreToSong } from '../midgard/musicxml/convert';
import { interpretMusicXml } from '../midgard/musicxml/interpret';
import { loadMusicXmlText } from '../midgard/musicxml/mxl';

const STAFF_SIZE_MM = 9;
const MEASURES_PER_COLUMN = 4;
// SHA-256 of the purified MusicXML used for the fingering audit.
const AUDITED_ETUDE_ID = '3017a247945ab182e8eb7e356d38016958e1cfb2778c739272c45296a5ac4054';

function applyGracePlacements(score: EasyScoreComposition, placements: ReturnType<typeof resolveMidgardGraceOverrides>): void {
  if (!placements.size) return;
  const notes = new Map(score.notes.flat(3).filter(isStaveNote).map((note) => [note.getAttribute('id'), note]));
  for (const [hostId, placement] of placements) {
    if (!placement) continue;
    const host = notes.get(hostId);
    if (!host) continue;
    for (const [sourceId, sourcePlacement] of placements) {
      if (sourcePlacement) continue;
      const modifiers = notes.get(sourceId)?.getModifiers();
      const group = modifiers?.find((modifier): modifier is GraceNoteGroup =>
        modifier instanceof GraceNoteGroup &&
        modifier.getGraceNotes().length === placement.notes.length &&
        modifier.getGraceNotes().every((note, index) => note.getAttribute('id') === placement.notes[index].id)
      );
      if (!group || !modifiers) continue;
      modifiers.splice(modifiers.indexOf(group), 1);
      host.addModifier(group.setPosition(Modifier.Position.LEFT), 0);
      break;
    }
  }
}

function renderScore(target: HTMLElement, song: Song, overrides: ReadonlyMap<string, StemOverride>, titleSpace: TitleSpaceBlocks, palette: NoteheadPalette) {
  const composition = song.music.composition as EasyScoreCompositionSpec;
  const added = addedHeads(song);
  const octaveEdits = octaveRangeEdits(song);
  const omitted = omittedHeads(song);
  for (const [id, heads] of added) {
    for (const index of heads.keys()) omitted.get(id)?.delete(index);
  }
  const gracePlacements = resolveMidgardGraceOverrides(song);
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
  const arrivals = valinorTieArrivals(spans);
  const chromatic = createChromaticStaves();
  const openingKey = composition.staves[0]?.measures[0]?.key ?? composition.staves[0]?.key ?? 'C';
  let stemTargets: ReturnType<typeof prepareStemTargets>;
  const publication = new Publication({
    ...composition,
    // The staff encodes sounding pitch. Written spellings remain in the note keys.
    accidentals: 'literal',
    showInlineClefs: false,
    staves: composition.staves.map((staff, staffIndex) => ({
      ...staff,
      key: 'C',
      showTimeSignature: false,
      measures: staff.measures.map((measure, measureIndex) => ({
        ...measure,
        key: 'C',
        showTimeSignature: staffIndex === 0 && measureIndex === 0,
      })),
    })),
    system: { ...composition.system, spaceBetweenStaves: 7 },
    continuous: {
      ...continuous,
      groups: [],
      spans,
      tieAppearance: VALINOR_TIE_APPEARANCE,
      preferredTieSide: (staff) => staff === composition.staves[0]?.id ? 'above' : 'below',
      measureNumbers: false,
      repeatClefs: false,
      measuresPerSystem: MEASURES_PER_COLUMN,
      leadingMeasureSlots: titleSpace % MEASURES_PER_COLUMN,
      verticalSpacing: 'profile',
      inkBounds: chromatic.inkBounds,
      minimumStaffDistance: chromatic.minimumStaffDistance,
      compactStaffDistance: chromatic.compactStaffDistance,
    },
  }).render(target, {
    paper: 'A4',
    transparentPaper: true,
    columnInkPadding: (element) => valinorNoteheadInkPadding(element, palette),
    rotatedColumns: {
      gutter: 4,
      startInRightColumn: titleSpace === MEASURES_PER_COLUMN,
      labelFirstMeasureEnd: true,
      tryEmergencyLayout: true,
      staffUnderlayClass: 'vf-valinor-chromatic-staff',
    },
    margins: { top: 8, right: 2, bottom: 8, left: 2 },
    showTitleBlock: false,
    pageNumbers: false,
    prepareScore: (score, emergencyMeasures) => {
      // Attach only to the opening stave, outside the repeated key-signature state.
      score.staves[0]?.[1]?.setKeySignature(openingKey);
      applyGracePlacements(score, gracePlacements);
      prepareAddedHeads(score, added);
      prepareOctaveChanges(score, octaveEdits);
      chromatic.prepareScore(score, emergencyMeasures);
      prepareTrueTime(score, composition.staves);
      stemTargets = prepareStemTargets(score, overrides, STAFF_SIZE_MM);
      prepareValinorTieArrivals(score, arrivals);
      prepareOmittedInk(score, omitted);
    },
    staffSize: STAFF_SIZE_MM,
    title: song.header.title,
    subtitle: song.header.composer,
  });
  for (const note of target.querySelectorAll<SVGGElement>('.vf-stavenote[data-vf-id]')) {
    const id = note.dataset.vfId?.replace(/^vf-/, '');
    const stem = id && stemTargets!.get(id);
    if (!stem) continue;
    note.dataset.stemTarget = stem.key;
    note.dataset.stemScope = stem.beamed ? 'Beam group' : 'Note';
  }
  for (const diagnostic of publication.diagnostics) console.warn('[Valinor engraving]', JSON.stringify(diagnostic));
  return arrivals;
}

export function mountValinorView(app: HTMLElement, savedEtude: Song | null): void {
  document.title = 'Valinor Sheet Music';
  const view = app.querySelector<HTMLElement>('#valinor')!;
  const pages = view.querySelector<HTMLElement>('.valinor-pages')!;
  void mountEtudeReference(view.querySelector<HTMLElement>('.valinor-reference')!);
  const status = view.querySelector<HTMLElement>('[role="status"]')!;
  const input = view.querySelector<HTMLInputElement>('input[type=file]')!;
  const etudeChoice = view.querySelector<HTMLButtonElement>('.valinor-song-choice')!;
  const palette = view.querySelector<HTMLSelectElement>('.valinor-palette select')!;
  const print = view.querySelector<HTMLButtonElement>('.valinor-print')!;
  const titleSpaceControl = mountTitleSpaceControl({
    libraryRow: view.querySelector<HTMLElement>('.valinor-page-controls')!,
    initial: TITLE_SPACE_DEFAULT,
    pageLabel: 'Valinor',
    onChange: () => {
      if (!displayedScore) return;
      renderPages(displayedScore.song, displayedScore.overrides);
      updateEditor();
    },
  });
  print.addEventListener('click', () => window.print());
  function renderPages(song: Song, overrides: ReadonlyMap<string, StemOverride>): void {
    const next = document.createElement('div');
    const noteheadPalette = palette.value as NoteheadPalette;
    const arrivals = renderScore(next, song, overrides, titleSpaceControl.getBlocks(), noteheadPalette);
    print.disabled = !next.childElementCount;
    const sheets = [...next.children].map((svg, index) => {
      const sheet = document.createElement('div');
      sheet.className = 'valinor-sheet';
      const pageNumber = document.createElement('div');
      pageNumber.className = 'valinor-page-number';
      pageNumber.textContent = String(index + 1);
      pageNumber.setAttribute('aria-hidden', 'true');
      sheet.append(svg, pageNumber);
      return sheet;
    });
    pages.replaceChildren(...sheets);
    colorValinorNoteheads(pages, song, noteheadPalette, arrivals);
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
  async function loadEtude(read: () => Promise<ArrayBuffer>, failure: string): Promise<void> {
    const id = ++loadId;
    status.textContent = 'Loading score…';
    try {
      const bytes = new Uint8Array(await read());
      if (id !== loadId) return;
      const { xmlText } = await loadMusicXmlText(bytes);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(xmlText));
      const scoreId = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      if (scoreId !== AUDITED_ETUDE_ID) {
        status.textContent = 'Choose the purified Chopin Étude MXL.';
        return;
      }
      let { song } = convertMusicXmlScoreToSong(interpretMusicXml(xmlText), { preview: false, songId: scoreId });
      if (savedEtude) {
        song.header.midgardEngraving = {
          gracePlacements: savedEtude.header.midgardEngraving?.gracePlacements,
        };
        const saved = new Map(savedEtude.music.composition.fingerings?.map((row) => [`${row.noteId}:${row.headIndex}`, row]));
        for (const row of song.music.composition.fingerings ?? []) {
          const key = `${row.noteId}:${row.headIndex}`;
          saved.set(key, { ...saved.get(key), ...row });
        }
        song.music.composition.fingerings = [...saved.values()];
      }
      song.header.playingVersionEdits = savedEtude?.header.playingVersionEdits ?? ETUDE_PLAYING_VERSION_EDITS;
      song = applyEtudeConfirmedFingerings(song);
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
      etudeChoice.setAttribute('aria-pressed', 'true');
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
    if (file) void loadEtude(() => file.arrayBuffer(), 'Could not open the purified Étude.');
    input.value = '';
  });

  function openLocalEtude(): void {
    void loadEtude(async () => {
      const response = await fetch('/__midgard_dev__/valinor-etude.mxl');
      if (!response.ok) throw new Error(`Étude request failed (${response.status})`);
      return response.arrayBuffer();
    }, 'Could not open the local purified Étude.');
  }

  etudeChoice.addEventListener('click', () => {
    if (displayedScore) {
      pages.scrollTo({ top: 0 });
    } else if (import.meta.env.DEV) {
      openLocalEtude();
    } else {
      input.click();
    }
  });
  if (import.meta.env.DEV) openLocalEtude();
}
