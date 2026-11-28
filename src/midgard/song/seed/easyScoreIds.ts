/**
 * Inject stable VexFlow-style [id="…"] options into EasyScore measure strings.
 * Event indexing matches Ballade decorate(): zero-based timed notes/rests per voice,
 * continuing across `;treble;` segments (ClefNote itself is not indexed).
 */

/** Split an EasyScore event list on top-level commas (respect parentheses / brackets). */
export function splitEasyScoreEvents(line: string): string[] {
  const events: string[] = [];
  let depthParen = 0;
  let depthBracket = 0;
  let start = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '(') depthParen++;
    else if (ch === ')') depthParen--;
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket--;
    else if (ch === ',' && depthParen === 0 && depthBracket === 0) {
      events.push(line.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = line.slice(start).trim();
  if (last) events.push(last);
  return events;
}

/** True when this EasyScore token is a quiet / invisible rest we prefer as skip. */
export function isQuietRestToken(token: string): boolean {
  return /quiet\s*=\s*"yes"/.test(token);
}

/** Extract duration token for skip conversion, e.g. q / q. / 8 / h. */
export function quietRestDuration(token: string): string {
  // Pattern: pitch/duration/r with optional dots before options
  const m = /^[^/]+\/([0-9a-z]+)\/r(\.*)/i.exec(token.trim());
  if (m) return m[1] + m[2];
  const m2 = /^[^/]+\/([0-9a-z]+\.*)/i.exec(token.trim());
  return m2 ? m2[1] : 'q';
}

function mergeIdIntoToken(token: string, id: string): string {
  if (/\bid\s*=/.test(token)) return token;
  const opt = token.match(/^(.*)\[([^\]]*)\]\s*$/);
  if (opt) {
    const body = opt[1];
    const options = opt[2].trim();
    const merged = options ? `${options}, id="${id}"` : `id="${id}"`;
    return `${body}[${merged}]`;
  }
  return `${token}[id="${id}"]`;
}

/**
 * Inject sequential IDs into one EasyScore voice string (may contain `;treble;`).
 * Returns the rewritten string and the list of assigned ids in order.
 */
export function injectIdsIntoEasyScoreString(
  music: string,
  idForIndex: (noteIndex: number) => string
): { text: string; ids: string[] } {
  const segments = music.split(/\s*;treble;\s*/);
  const ids: string[] = [];
  let noteIndex = 0;
  const rewritten = segments.map((segment, segIdx) => {
    const events = splitEasyScoreEvents(segment);
    const parts = events.map((ev) => {
      const id = idForIndex(noteIndex);
      ids.push(id);
      noteIndex++;
      return mergeIdIntoToken(ev, id);
    });
    const joined = parts.join(', ');
    return segIdx === 0 ? joined : joined;
  });
  // Re-join with the inline clef marker when present.
  if (segments.length === 1) return { text: rewritten[0] ?? '', ids };
  return { text: rewritten.join(' ;treble; '), ids };
}

export function noteId(hand: 'r' | 'l', bar1Based: number, voice: number, noteIndex: number): string {
  return `${hand}${bar1Based}-${voice}-${noteIndex}`;
}
