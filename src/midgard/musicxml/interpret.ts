/**
 * MusicXML → temporary intermediate representation.
 *
 * Cursor / duration / chord / grace / backup / forward behaviour studied from
 * OpenSheetMusicDisplay 3.0.0 `InstrumentReader.readNextXmlMeasure`
 * (BSD-3-Clause — see NOTICE-OSMD.md). Re-implemented for midGard IR;
 * no OSMD runtime import.
 */

import {
  R,
  type Rational,
  applyDots,
  durationFromMusicXml,
  durationFromNoteType,
  rAdd,
  rCmp,
  rEq,
  rIsNegative,
  rMax,
  rSub,
} from './rational';
import type {
  MusicXmlAttributesIR,
  MusicXmlMeasureIR,
  MusicXmlNoteEventIR,
  MusicXmlPartIR,
  MusicXmlPitchIR,
  MusicXmlScoreIR,
} from './types';
import { intOf, parseMusicXmlDocument, textOf, type XmlElementLike } from './xmlDom';

const ZERO = R(0, 1);

function pushUnique(list: string[], item: string): void {
  if (!list.includes(item)) list.push(item);
}

function parsePitch(noteEl: XmlElementLike): MusicXmlPitchIR | null {
  const pitch = noteEl.element('pitch');
  if (!pitch) return null;
  const step = textOf(pitch.element('step')).toUpperCase();
  const octave = intOf(pitch.element('octave'));
  const alterRaw = textOf(pitch.element('alter'));
  const alter = alterRaw === '' ? 0 : Number(alterRaw);
  if (!/^[A-G]$/.test(step) || !Number.isFinite(octave)) return null;
  return { step, alter: Number.isFinite(alter) ? alter : 0, octave };
}

function readTies(noteEl: XmlElementLike): { tieStart: boolean; tieStop: boolean } {
  let tieStart = false;
  let tieStop = false;
  for (const tie of noteEl.elementsNamed('tie')) {
    const t = tie.getAttribute('type');
    if (t === 'start') tieStart = true;
    if (t === 'stop') tieStop = true;
  }
  // Also honour <notations><tied/> which MuseScore often emits alongside <tie/>.
  const notations = noteEl.elementsNamed('notations');
  for (const n of notations) {
    for (const tied of n.elementsNamed('tied')) {
      const t = tied.getAttribute('type');
      if (t === 'start') tieStart = true;
      if (t === 'stop') tieStop = true;
    }
  }
  return { tieStart, tieStop };
}

function readTimeModification(
  noteEl: XmlElementLike
): { actualNotes: number; normalNotes: number } | null {
  const tm = noteEl.element('time-modification');
  if (!tm) return null;
  const actualNotes = intOf(tm.element('actual-notes'));
  const normalNotes = intOf(tm.element('normal-notes'));
  if (!Number.isFinite(actualNotes) || !Number.isFinite(normalNotes)) return null;
  return { actualNotes, normalNotes };
}

/**
 * Read a single unambiguous MusicXML fingering digit (1–5).
 * Alternates, substitutions, pluck, and multi-value markings are unsupported.
 */
function readFingering(noteEl: XmlElementLike, unsupported: string[]): {
  fingering: number | null;
  fingeringUnsupported: boolean;
} {
  const notations = noteEl.elementsNamed('notations');
  const fingers: XmlElementLike[] = [];
  for (const n of notations) {
    for (const tech of n.elementsNamed('technical')) {
      for (const f of tech.elementsNamed('fingering')) {
        fingers.push(f);
      }
      for (const child of tech.elements()) {
        const name = child.localName.toLowerCase();
        if (name === 'fingering') continue;
        if (name === 'pluck' || name === 'fingernails' || name === 'thumb-position') {
          pushUnique(unsupported, `notations/technical/${name}`);
        }
      }
    }
  }
  if (fingers.length === 0) return { fingering: null, fingeringUnsupported: false };
  if (fingers.length > 1) {
    pushUnique(unsupported, 'notations/technical/fingering-multiple');
    return { fingering: null, fingeringUnsupported: true };
  }
  const el = fingers[0]!;
  if (el.getAttribute('substitution') === 'yes' || el.getAttribute('alternate') === 'yes') {
    pushUnique(unsupported, 'notations/technical/fingering-alternate-or-substitution');
    return { fingering: null, fingeringUnsupported: true };
  }
  const raw = textOf(el).trim();
  if (!/^[1-5]$/.test(raw)) {
    pushUnique(unsupported, 'notations/technical/fingering-non-digit');
    return { fingering: null, fingeringUnsupported: true };
  }
  return { fingering: Number(raw), fingeringUnsupported: false };
}

function readAttributes(
  attrEl: XmlElementLike,
  at: Rational,
  unsupported: string[]
): MusicXmlAttributesIR {
  const clefs = attrEl.elementsNamed('clef').map((clef) => {
    const staff = Number.parseInt(clef.getAttribute('number') ?? '1', 10) || 1;
    const sign = textOf(clef.element('sign'));
    const line = intOf(clef.element('line'), 0);
    const octaveChangeRaw = textOf(clef.element('clef-octave-change'));
    const octaveChange =
      octaveChangeRaw === '' ? undefined : Number.parseInt(octaveChangeRaw, 10);
    return { staff, sign, line, octaveChange };
  });

  const key = attrEl.element('key');
  const time = attrEl.element('time');
  const divisions = intOf(attrEl.element('divisions'));
  const staves = intOf(attrEl.element('staves'));

  // Record uncommon attribute children for later phases.
  for (const child of attrEl.elements()) {
    const name = child.localName.toLowerCase();
    if (
      name === 'divisions' ||
      name === 'key' ||
      name === 'time' ||
      name === 'staves' ||
      name === 'clef' ||
      name === 'staff-details'
    ) {
      continue;
    }
    pushUnique(unsupported, `attributes/${name}`);
  }

  return {
    at,
    divisions: Number.isFinite(divisions) ? divisions : undefined,
    keyFifths: key ? intOf(key.element('fifths')) : undefined,
    keyMode: key ? textOf(key.element('mode')) || undefined : undefined,
    timeBeats: time ? intOf(time.element('beats')) : undefined,
    timeBeatType: time ? intOf(time.element('beat-type')) : undefined,
    staves: Number.isFinite(staves) ? staves : undefined,
    clefs,
  };
}

function interpretNote(
  noteEl: XmlElementLike,
  state: {
    cursor: Rational;
    previousOnset: Rational;
    divisions: number;
  },
  unsupported: string[]
): { event: MusicXmlNoteEventIR; advance: Rational | null; newPreviousOnset: Rational | null } {
  const isChord = noteEl.element('chord') !== null;
  const graceEl = noteEl.element('grace');
  const isGrace = graceEl !== null;
  const isRest = noteEl.element('rest') !== null;
  const type = textOf(noteEl.element('type')) || null;
  const dots = noteEl.elementsNamed('dot').length;
  const staff = Number.parseInt(textOf(noteEl.element('staff')) || '1', 10) || 1;
  const voice = textOf(noteEl.element('voice')) || '1';
  const stem = textOf(noteEl.element('stem')) || null;
  const durationRaw = textOf(noteEl.element('duration'));
  const durationDivisions =
    durationRaw === '' ? null : Number.parseInt(durationRaw, 10);

  if (state.divisions <= 0 && !isGrace) {
    throw new Error('MusicXML note encountered before <divisions> was set');
  }

  let duration: Rational;
  if (isGrace) {
    const base = durationFromNoteType(type ?? undefined) ?? R(0, 1);
    duration = applyDots(base, dots);
  } else if (durationDivisions !== null && Number.isFinite(durationDivisions)) {
    // Timeline authority: MusicXML duration / divisions (OSMD formula).
    duration = durationFromMusicXml(durationDivisions, state.divisions);
  } else {
    const base = durationFromNoteType(type ?? undefined);
    if (!base) throw new Error('MusicXML note missing both <duration> and usable <type>');
    duration = applyDots(base, dots);
    pushUnique(unsupported, 'note-without-duration');
  }

  const timeModification = readTimeModification(noteEl);
  if (timeModification) {
    // Preserve ratio for G3+; timeline uses written <duration> when present (Étude encodes reduced durations).
    pushUnique(unsupported, 'time-modification-recorded');
  }

  const onset = isChord ? state.previousOnset : state.cursor;
  const { tieStart, tieStop } = readTies(noteEl);
  if (tieStart || tieStop) pushUnique(unsupported, 'tie-recorded');

  if (noteEl.element('notations')) {
    const notations = noteEl.elementsNamed('notations');
    for (const n of notations) {
      for (const child of n.elements()) {
        const name = child.localName.toLowerCase();
        if (name === 'technical') continue; // fingering handled below
        if (name === 'tied' || name === 'tuplet' || name === 'slur' || name === 'articulations') {
          pushUnique(unsupported, `notations/${name}`);
        } else {
          pushUnique(unsupported, `notations/${name}`);
        }
      }
    }
  }

  const { fingering, fingeringUnsupported } = isRest
    ? { fingering: null, fingeringUnsupported: false }
    : readFingering(noteEl, unsupported);

  const pitch = isRest ? null : parsePitch(noteEl);
  if (!isRest && !pitch && !noteEl.element('unpitched')) {
    pushUnique(unsupported, 'note-missing-pitch');
  }
  if (noteEl.element('unpitched')) pushUnique(unsupported, 'unpitched');

  const event: MusicXmlNoteEventIR = {
    kind: isRest ? 'rest' : 'note',
    staff,
    voice,
    onset,
    duration,
    durationDivisions: Number.isFinite(durationDivisions as number)
      ? (durationDivisions as number)
      : null,
    divisions: state.divisions,
    type,
    dots,
    chord: isChord,
    grace: isGrace,
    graceSlash: graceEl?.getAttribute('slash') === 'yes',
    pitch,
    tieStart,
    tieStop,
    timeModification,
    stem,
    fingering,
    fingeringUnsupported,
  };

  // Cursor rules (OSMD InstrumentReader):
  // - grace: never advances
  // - chord: shares previous onset; never advances
  // - otherwise: previousOnset ← cursor; cursor ← cursor + duration
  if (isGrace) {
    return { event, advance: null, newPreviousOnset: null };
  }
  if (isChord) {
    return { event, advance: null, newPreviousOnset: null };
  }
  return {
    event,
    advance: duration,
    newPreviousOnset: state.cursor,
  };
}

function interpretMeasure(
  measureEl: XmlElementLike,
  index: number,
  initialDivisions: number
): { measure: MusicXmlMeasureIR; divisions: number } {
  const unsupported: string[] = [];
  const number = measureEl.getAttribute('number') ?? String(index);
  const implicit = measureEl.getAttribute('implicit') === 'yes';

  let divisions = initialDivisions;
  let cursor = ZERO;
  let previousOnset = ZERO;
  let timelineEnd = ZERO;
  const attributes: MusicXmlAttributesIR[] = [];
  const events: MusicXmlNoteEventIR[] = [];

  for (const child of measureEl.elements()) {
    const name = child.localName.toLowerCase();
    if (name === 'attributes') {
      const snap = readAttributes(child, cursor, unsupported);
      if (snap.divisions !== undefined) divisions = snap.divisions;
      attributes.push(snap);
      continue;
    }
    if (name === 'note') {
      if (divisions <= 0 && child.element('grace') === null) {
        // Some exporters put divisions after the first notes — record and attempt type-based duration.
        pushUnique(unsupported, 'note-before-divisions');
      }
      const result = interpretNote(
        child,
        { cursor, previousOnset, divisions: divisions > 0 ? divisions : 1 },
        unsupported
      );
      events.push(result.event);
      if (result.newPreviousOnset) previousOnset = result.newPreviousOnset;
      if (result.advance) {
        cursor = rAdd(cursor, result.advance);
        timelineEnd = rMax(timelineEnd, cursor);
      }
      continue;
    }
    if (name === 'backup') {
      if (divisions <= 0) throw new Error(`<backup> in measure ${number} before divisions`);
      const d = intOf(child.element('duration'));
      if (!Number.isFinite(d)) throw new Error(`Invalid <backup> duration in measure ${number}`);
      const delta = durationFromMusicXml(d, divisions);
      cursor = rSub(cursor, delta);
      if (rIsNegative(cursor)) cursor = ZERO;
      previousOnset = rSub(previousOnset, delta);
      if (rIsNegative(previousOnset)) previousOnset = ZERO;
      continue;
    }
    if (name === 'forward') {
      if (divisions <= 0) throw new Error(`<forward> in measure ${number} before divisions`);
      const d = intOf(child.element('duration'));
      if (!Number.isFinite(d)) throw new Error(`Invalid <forward> duration in measure ${number}`);
      const delta = durationFromMusicXml(d, divisions);
      cursor = rAdd(cursor, delta);
      timelineEnd = rMax(timelineEnd, cursor);
      continue;
    }
    if (name === 'print' || name === 'barline' || name === 'direction' || name === 'harmony') {
      pushUnique(unsupported, name);
      continue;
    }
    if (name === 'sound') {
      pushUnique(unsupported, 'sound');
      continue;
    }
    pushUnique(unsupported, name);
  }

  return {
    divisions,
    measure: {
      index,
      number,
      implicit,
      attributes,
      events,
      timelineEnd,
      unsupported,
    },
  };
}

function readPartListNames(root: XmlElementLike): Map<string, { name: string | null; abbreviation: string | null }> {
  const map = new Map<string, { name: string | null; abbreviation: string | null }>();
  const partList = root.element('part-list');
  if (!partList) return map;
  for (const sp of partList.elementsNamed('score-part')) {
    const id = sp.getAttribute('id') ?? '';
    map.set(id, {
      name: textOf(sp.element('part-name')) || null,
      abbreviation: textOf(sp.element('part-abbreviation')) || null,
    });
  }
  return map;
}

/**
 * Interpret a MusicXML document string into a temporary score IR.
 */
export function interpretMusicXml(xmlText: string): MusicXmlScoreIR {
  const doc = parseMusicXmlDocument(xmlText);
  if (doc.parseError || !doc.documentElement) {
    throw new Error(`Invalid MusicXML: ${doc.parseError ?? 'no root'}`);
  }
  const root = doc.documentElement;
  const rootName = root.localName.toLowerCase();
  if (rootName !== 'score-partwise') {
    throw new Error(
      `Unsupported MusicXML root <${root.localName}> (Phase G2 supports score-partwise only)`
    );
  }

  const warnings: string[] = [];
  const unsupportedSummary: string[] = [];
  const version = root.getAttribute('version');

  const workTitle = textOf(root.element('work')?.element('work-title') ?? null) || null;
  let composer: string | null = null;
  const identification = root.element('identification');
  if (identification) {
    for (const c of identification.elementsNamed('creator')) {
      if ((c.getAttribute('type') ?? '') === 'composer' || !composer) {
        composer = textOf(c) || composer;
      }
    }
  }
  // Prefer credit-words title when work-title is empty.
  let title = workTitle;
  for (const credit of root.elementsNamed('credit')) {
    const type = textOf(credit.element('credit-type'));
    if (type === 'title' && !title) title = textOf(credit.element('credit-words')) || title;
    if (type === 'composer' && !composer) composer = textOf(credit.element('credit-words')) || composer;
  }

  const names = readPartListNames(root);
  const parts: MusicXmlPartIR[] = [];

  for (const partEl of root.elementsNamed('part')) {
    const id = partEl.getAttribute('id') ?? `part-${parts.length + 1}`;
    const meta = names.get(id);
    let divisions = 0;
    const measures: MusicXmlMeasureIR[] = [];
    const measureEls = partEl.elementsNamed('measure');
    measureEls.forEach((mEl, index) => {
      const { measure, divisions: nextDiv } = interpretMeasure(mEl, index, divisions);
      divisions = nextDiv;
      for (const u of measure.unsupported) pushUnique(unsupportedSummary, u);
      measures.push(measure);
    });
    parts.push({
      id,
      name: meta?.name ?? null,
      abbreviation: meta?.abbreviation ?? null,
      measures,
    });
  }

  if (parts.length === 0) warnings.push('score-partwise contains no <part> elements');

  return {
    version,
    title,
    composer,
    parts,
    warnings,
    unsupportedSummary,
  };
}

/** Convenience: first part’s measure by MusicXML number attribute. */
export function findMeasureByNumber(
  score: MusicXmlScoreIR,
  measureNumber: string,
  partIndex = 0
): MusicXmlMeasureIR | null {
  const part = score.parts[partIndex];
  if (!part) return null;
  return part.measures.find((m) => m.number === measureNumber) ?? null;
}

/** Detect a short opening pickup, including exports without an implicit marker. */
export function isTypeBAnacrusisCandidate(measure: MusicXmlMeasureIR): boolean {
  if (measure.timelineEnd.n <= 0) return false;
  const meter = measure.attributes.find((attrs) =>
    attrs.at.n === 0 && attrs.timeBeats && attrs.timeBeatType
  );
  if (!meter?.timeBeats || !meter.timeBeatType) return measure.implicit;

  const full = R(meter.timeBeats, meter.timeBeatType);
  const hasTimedPitch = measure.events.some((event) => !event.grace && event.pitch);
  return rCmp(measure.timelineEnd, full) < 0 && (measure.implicit || hasTimedPitch);
}

export { ZERO };
