import { measureCamelotCollisions, type CamelotMeasureCollisions } from './camelotStems';
import { loadTorrentFingerings } from './torrentFingering';
import { mountScoreReference } from './referenceScore';
import { VALINOR_SONGS, type ValinorSongChoice } from './songCatalog';
import { ETUDE_PLAYING_VERSION_EDITS } from '../midgard/dev/etudePlayingVersion';
import { addedHeads, octaveRangeEdits, omittedHeads, prepareAddedHeads, prepareOctaveChanges, prepareOmittedInk } from './playingVersion';
import { applyEtudeConfirmedFingerings } from '../midgard/dev/etudeFingeringMatch';
import { resolveMidgardGraceOverrides } from '../midgard/specialStaff/playingCopy';
import { prepareValinorTieArrivals, valinorTieArrivals, VALINOR_TIE_APPEARANCE } from './ties';
import { mountTitleSpaceControl, TITLE_SPACE_DEFAULT, type TitleSpaceBlocks } from '../midgard/ui/titleSpaceControl';
import { prepareTrueTime } from './trueTime';
import { colorValinorNoteheads, valinorNoteheadInkPadding, type NoteheadPalette } from './noteheadColors';
import { prepareStemTargets, readStemOverrides, saveStemOverride, updateStemOverride, type StemChoice, type StemOverride } from './stemOverrides';
import type { SongRepository } from '../midgard/song/repository';
import type { Song, SongTitleBlock } from '../midgard/song/types';
import { createChromaticStaves, DEFAULT_STAFF_COLOR_LEVEL, VALINOR_STAFF_PALETTES } from './chromaticStaff';
import { GraceNoteGroup, isStaveNote, Modifier, Publication, type EasyScoreComposition, type EasyScoreCompositionSpec } from '../midgard/engine';
import { convertMusicXmlScoreToSong } from '../midgard/musicxml/convert';
import { interpretMusicXml } from '../midgard/musicxml/interpret';
import { loadMusicXmlText } from '../midgard/musicxml/mxl';

const STAFF_SIZE_MM = 9;
type MeasuresPerColumn = NonNullable<Song['header']['valinorMeasuresPerColumn']>;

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

function renderScore(
  target: HTMLElement,
  song: Song,
  overrides: ReadonlyMap<string, StemOverride>,
  titleSpace: TitleSpaceBlocks,
  measuresPerColumn: MeasuresPerColumn,
  palette: NoteheadPalette,
  staffPalette: Parameters<typeof createChromaticStaves>[0],
  camelot: boolean,
  inspectCollisions?: (collisions: Map<number, CamelotMeasureCollisions>) => void
) {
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
  const spans = (continuous?.spans ?? []).filter(({ from, to }) => !graceIds.has(from) && !graceIds.has(to));
  for (const edit of song.header.playingVersionEdits ?? []) {
    if (edit.kind !== 'add-tie') continue;
    const { from, to, fromHead, toHead } = edit;
    if (spans.some((span) => span.kind === 'tie' && span.from === from && span.to === to &&
        (span.fromHead ?? 0) === fromHead && (span.toHead ?? 0) === toHead)) continue;
    spans.push({ kind: 'tie', id: `playing-tie-${from}-${fromHead}-${to}-${toHead}`, from, to, fromHead, toHead });
  }
  const arrivals = valinorTieArrivals(spans);
  const chromatic = createChromaticStaves(staffPalette, camelot);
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
      courtesyClefs: false,
      measuresPerSystem: measuresPerColumn,
      leadingMeasureSlots: titleSpace < measuresPerColumn ? titleSpace : 0,
      verticalSpacing: 'profile',
      inkBounds: chromatic.inkBounds,
      minimumStaffDistance: chromatic.minimumStaffDistance,
      fixedStaffDistance: chromatic.fixedStaffDistance,
      compactStaffDistance: chromatic.compactStaffDistance,
    },
  }).render(target, {
    paper: 'A4',
    transparentPaper: true,
    columnInkPadding: (element) => valinorNoteheadInkPadding(element, palette),
    rotatedColumns: {
      gutter: 4,
      startInRightColumn: titleSpace >= measuresPerColumn,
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
    inspectScore: inspectCollisions && ((score) => inspectCollisions(measureCamelotCollisions(score, stemTargets))),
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

function makeTitleBlock(title: SongTitleBlock, compact: boolean): HTMLElement {
  const block = document.createElement('div');
  block.className = 'valinor-title-block';
  if (compact) block.classList.add('valinor-title-block--compact');
  const label = document.createElement('h2');
  label.textContent = title.title;
  block.append(label);
  const credits = [title.composer, title.arranger && `Arranged by ${title.arranger}`].filter(Boolean).join(' · ');
  for (const [text, className] of [
    [title.subtitle, ''],
    [credits, ''],
    [title.transcriber && `Transcribed by ${title.transcriber}`, ''],
    [title.tempo, 'valinor-title-tempo'],
  ]) {
    if (!text) continue;
    const line = document.createElement('p');
    line.className = className;
    line.textContent = text;
    block.append(line);
  }
  return block;
}

async function loadSongPresentation(
  repo: SongRepository, song: Song, recordId: string, choice: ValinorSongChoice, measuresPerColumn: MeasuresPerColumn
): Promise<Song> {
  const { titleBlock } = choice;
  song.header.titleBlock = titleBlock;
  song.header.valinorMeasuresPerColumn = measuresPerColumn;
  try {
    const stored = await repo.get(recordId);
    if (choice.key === 'etude-torrent') {
      song = loadTorrentFingerings(song, stored);
      if (!stored) await repo.create(song);
      else if (
        !stored.header.extras?.torrentPageOneFingeringSeeded ||
        !stored.header.extras?.torrentPageTwoFingeringSeeded ||
        !stored.header.extras?.torrentPageThreeFingeringSeeded ||
        !stored.header.extras?.torrentM16TieSeeded ||
        !stored.header.extras?.torrentPageFourFingeringSeeded ||
        !stored.header.extras?.torrentPageFiveFingeringSeeded
      ) {
        await repo.update(song);
      }
      return song;
    }
    if (!stored) {
      await repo.create(song);
      return song;
    }
    const savedCount = stored.header.valinorMeasuresPerColumn;
    song.header.titleBlock = stored.header.titleBlock ?? titleBlock;
    if (savedCount === 3 || savedCount === 4) song.header.valinorMeasuresPerColumn = savedCount;
    if (!stored.header.titleBlock || savedCount !== song.header.valinorMeasuresPerColumn) {
      await repo.update({ ...stored, header: {
        ...stored.header,
        titleBlock: song.header.titleBlock,
        valinorMeasuresPerColumn: song.header.valinorMeasuresPerColumn,
      } });
    }
  } catch (error) {
    console.warn('[Valinor song settings]', error);
  }
  return song;
}

export function mountValinorView(app: HTMLElement, savedEtude: Song | null, repo: SongRepository): void {
  document.title = 'Valinor Sheet Music';
  const view = app.querySelector<HTMLElement>('#valinor')!;
  const pages = view.querySelector<HTMLElement>('.valinor-pages')!;
  const reference = view.querySelector<HTMLElement>('.valinor-reference')!;
  const status = view.querySelector<HTMLElement>('[role="status"]')!;
  const input = view.querySelector<HTMLInputElement>('input[type=file]')!;
  const songButtons = [...view.querySelectorAll<HTMLButtonElement>('.valinor-song-choice')];
  const palette = view.querySelector<HTMLSelectElement>('.valinor-palette select')!;
  const worksheetButtons = [...view.querySelectorAll<HTMLButtonElement>('[data-worksheet-colors]')];
  let worksheetColors = false;
  const staffColorButtons = [...view.querySelectorAll<HTMLButtonElement>('[data-staff-colors]')];
  let staffColorLevel = DEFAULT_STAFF_COLOR_LEVEL - 1;
  const columnControl = view.querySelector<HTMLSelectElement>('.valinor-measures-per-column')!;
  let layoutRecordId: string | undefined;
  let layoutSave: Promise<void> | undefined;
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
  const rotationButtons = [...view.querySelectorAll<HTMLButtonElement>('[data-paper-rotation]')];
  for (const button of rotationButtons) {
    button.addEventListener('click', () => {
      pages.classList.toggle('valinor-pages--rotated', button.dataset.paperRotation === 'on');
      for (const choice of rotationButtons) {
        choice.setAttribute('aria-pressed', String(choice === button));
      }
    });
  }
  const camelotButtons = [...view.querySelectorAll<HTMLButtonElement>('[data-camelot-staffs]')];
  for (const button of camelotButtons) {
    button.addEventListener('click', () => {
      view.classList.toggle('valinor-camelot-enabled', button.dataset.camelotStaffs === 'on');
      for (const choice of camelotButtons) {
        choice.setAttribute('aria-pressed', String(choice === button));
      }
      refreshScoreColors();
    });
  }
  print.addEventListener('click', () => window.print());
  function renderPages(song: Song, overrides: ReadonlyMap<string, StemOverride>): void {
    const next = document.createElement('div');
    const noteheadPalette: NoteheadPalette = worksheetColors && palette.value === 'off'
      ? 'classic-colors'
      : palette.value as NoteheadPalette;
    const titleSpace = titleSpaceControl.getBlocks();
    const camelot = view.classList.contains('valinor-camelot-enabled');
    const draw = (stems: ReadonlyMap<string, StemOverride>, inspect?: (value: Map<number, CamelotMeasureCollisions>) => void) => {
      next.replaceChildren();
      return renderScore(
        next, song, stems, titleSpace, song.header.valinorMeasuresPerColumn ?? 4,
        noteheadPalette, VALINOR_STAFF_PALETTES[staffColorLevel], camelot, inspect
      );
    };
    let baseline = new Map<number, CamelotMeasureCollisions>();
    let arrivals = draw(overrides, camelot ? (value) => { baseline = value; } : undefined);
    const trial = new Map(overrides);
    const trialMeasures = [...baseline].filter(([, { flips }]) => flips.size > 0);
    for (const [, { flips }] of trialMeasures) {
      for (const [key, flip] of flips) trial.set(key, { ...overrides.get(key), ...flip });
    }
    if (trialMeasures.length) {
      let remaining = new Map<number, CamelotMeasureCollisions>();
      arrivals = draw(trial, (value) => { remaining = value; });
      const rejected = trialMeasures.filter(([index, { count }]) => (remaining.get(index)?.count ?? 0) >= count);
      if (rejected.length) {
        for (const [, { flips }] of rejected) {
          for (const key of flips.keys()) {
            const original = overrides.get(key);
            if (original) trial.set(key, original);
            else trial.delete(key);
          }
        }
        arrivals = draw(trial, (value) => { remaining = value; });
      }
      baseline = remaining;
    }
    if (baseline.size) {
      const firstMeasure = song.music.measure0.kind === 'anacrusis' ? 0 : 1;
      pages.dataset.camelotCollisionReview = [...baseline.keys()].map((index) => index + firstMeasure).join(', ');
    } else {
      delete pages.dataset.camelotCollisionReview;
    }
    print.disabled = !next.childElementCount;
    const sheets = [...next.children].map((svg, index) => {
      const sheet = document.createElement('div');
      sheet.className = 'valinor-sheet';
      const pageNumber = document.createElement('div');
      pageNumber.className = 'valinor-page-number';
      pageNumber.textContent = String(index + 1);
      pageNumber.setAttribute('aria-hidden', 'true');
      sheet.append(svg, pageNumber);
      if (index === 0 && titleSpace > 0) {
        const { title, composer, tempoMarking, titleBlock } = song.header;
        sheet.append(makeTitleBlock(titleBlock ?? { title, composer, tempo: tempoMarking }, titleSpace === 1));
      }
      const frame = document.createElement('div');
      frame.className = 'valinor-sheet-frame';
      frame.append(sheet);
      return frame;
    });
    pages.replaceChildren(...sheets);
    colorValinorNoteheads(pages, song, noteheadPalette, arrivals, worksheetColors);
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

  function refreshScoreColors(): void {
    if (!displayedScore) return;
    renderPages(displayedScore.song, displayedScore.overrides);
    updateEditor();
  }

  columnControl.addEventListener('change', () => {
    if (!displayedScore || !layoutRecordId || layoutSave) return;
    const recordId = layoutRecordId;
    const value = columnControl.value === '3' ? 3 : 4;
    const { song } = displayedScore;
    song.header.valinorMeasuresPerColumn = value;
    columnControl.disabled = true;
    layoutSave = (async () => {
      try {
        const stored = await repo.get(recordId);
        if (!stored) throw new Error('Song record unavailable');
        await repo.update({ ...stored, header: { ...stored.header, valinorMeasuresPerColumn: value } });
      } catch (error) {
        console.warn('[Valinor song settings]', error);
        if (displayedScore?.song === song) status.textContent = 'Could not save measures per column.';
      } finally {
        layoutSave = undefined;
        columnControl.disabled = !displayedScore;
      }
    })();
    refreshScoreColors();
  });

  palette.addEventListener('change', refreshScoreColors);
  for (const button of worksheetButtons) {
    button.addEventListener('click', () => {
      const enabled = button.dataset.worksheetColors === 'on';
      if (enabled === worksheetColors) return;
      worksheetColors = enabled;
      for (const choice of worksheetButtons) {
        choice.setAttribute('aria-pressed', String(choice === button));
      }
      refreshScoreColors();
    });
  }

  staffColorButtons.forEach((button, index) => {
    button.addEventListener('click', () => {
      if (staffColorLevel === index) return;
      staffColorLevel = index;
      for (const choice of staffColorButtons) {
        choice.setAttribute('aria-pressed', String(choice === button));
      }
      refreshScoreColors();
    });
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
  let selectedSong: ValinorSongChoice | undefined;
  let requestedFile: ValinorSongChoice | undefined;
  let referenceRequest: AbortController | undefined;

  async function loadSong(choice: ValinorSongChoice, read: () => Promise<ArrayBuffer>): Promise<void> {
    const id = ++loadId;
    status.textContent = 'Loading score…';
    try {
      const bytes = new Uint8Array(await read());
      if (id !== loadId) return;
      const { xmlText } = await loadMusicXmlText(bytes);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(xmlText));
      const scoreId = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      if (scoreId !== choice.scoreId) {
        status.textContent = `Choose the purified MXL for ${choice.title}.`;
        return;
      }
      let { song } = convertMusicXmlScoreToSong(interpretMusicXml(xmlText), { preview: false, songId: scoreId });
      if (choice.key === 'etude' && savedEtude) {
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
      if (choice.key === 'etude') {
        song.header.playingVersionEdits = savedEtude?.header.playingVersionEdits ?? ETUDE_PLAYING_VERSION_EDITS;
        song = applyEtudeConfirmedFingerings(song);
      }
      if (choice.key === 'etude-torrent') {
        song.header.title = choice.title;
        song.header.composer = choice.credit;
      }
      const recordId = choice.key === 'etude' ? savedEtude?.header.id ?? scoreId : scoreId;
      while (layoutSave) await layoutSave;
      if (id !== loadId) return;
      song = await loadSongPresentation(repo, song, recordId, choice, choice.key === 'etude-torrent' ? 3 : 4);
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
      layoutRecordId = recordId;
      columnControl.value = String(song.header.valinorMeasuresPerColumn);
      columnControl.disabled = !!layoutSave;
      selectedSong = choice;
      for (const button of songButtons) {
        button.setAttribute('aria-pressed', String(button.dataset.songKey === choice.key));
      }
      pages.scrollTop = 0;
      reference.setAttribute('aria-label', `Original score for ${choice.title}`);
      referenceRequest?.abort();
      referenceRequest = new AbortController();
      void mountScoreReference(reference, choice.referenceFile, referenceRequest.signal);
      active = storageAvailable ? { song, id: scoreId, overrides } : undefined;
      selected = undefined;
      editing = false;
      updateEditor();
      status.textContent = storageAvailable ? '' : 'Stem editing needs access to local browser storage.';
    } catch (error) {
      if (id !== loadId) return;
      console.error('[Valinor]', error);
      status.textContent = `Could not open ${choice.title}.`;
    }
  }

  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file && requestedFile) void loadSong(requestedFile, () => file.arrayBuffer());
    input.value = '';
  });

  function openLocalSong(choice: ValinorSongChoice): void {
    void loadSong(choice, async () => {
      const response = await fetch(choice.devMxlUrl);
      if (!response.ok) throw new Error(`Score request failed (${response.status})`);
      return response.arrayBuffer();
    });
  }

  for (const button of songButtons) {
    const choice = VALINOR_SONGS.find(({ key }) => key === button.dataset.songKey)!;
    button.addEventListener('click', () => {
      if (selectedSong === choice) {
        // Selecting the visible score also cancels a pending switch to another song.
        loadId++;
        status.textContent = '';
        pages.scrollTop = 0;
        reference.scrollTop = 0;
      } else if (import.meta.env.DEV) {
        openLocalSong(choice);
      } else {
        requestedFile = choice;
        input.click();
      }
    });
  }
  if (import.meta.env.DEV) openLocalSong(VALINOR_SONGS[0]);
}
