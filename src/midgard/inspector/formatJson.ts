/**
 * Pretty-print Song fragments as monospaced inspector lines with per-value tones.
 */

import type { InspectorTone } from './renderStatus';

export interface InspectorLine {
  text: string;
  tone: InspectorTone;
  indent: number;
}

function indentOf(n: number): number {
  return Math.max(0, n);
}

/** Emit a JSON value; `tone` colours the whole subtree unless a custom walker applies. */
export function linesForJson(
  value: unknown,
  indent: number,
  tone: InspectorTone,
  key?: string
): InspectorLine[] {
  const lines: InspectorLine[] = [];
  const prefix = key !== undefined ? `${JSON.stringify(key)}: ` : '';

  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    lines.push({ text: `${prefix}${JSON.stringify(value)}`, tone, indent: indentOf(indent) });
    return lines;
  }
  if (typeof value === 'string') {
    lines.push({ text: `${prefix}${JSON.stringify(value)}`, tone, indent: indentOf(indent) });
    return lines;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      lines.push({ text: `${prefix}[]`, tone, indent: indentOf(indent) });
      return lines;
    }
    lines.push({ text: `${prefix}[`, tone, indent: indentOf(indent) });
    value.forEach((item, i) => {
      const child = linesForJson(item, indent + 1, tone);
      child.forEach((line, li) => {
        const isLastLineOfItem = li === child.length - 1;
        const needsComma = i < value.length - 1 && isLastLineOfItem;
        lines.push({
          text: needsComma ? `${line.text},` : line.text,
          tone: line.tone,
          indent: line.indent,
        });
      });
    });
    lines.push({ text: `]`, tone, indent: indentOf(indent) });
    return lines;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) {
      lines.push({ text: `${prefix}{}`, tone, indent: indentOf(indent) });
      return lines;
    }
    lines.push({ text: `${prefix}{`, tone, indent: indentOf(indent) });
    entries.forEach(([k, v], i) => {
      const child = linesForJson(v, indent + 1, tone, k);
      child.forEach((line, li) => {
        const isLastLineOfEntry = li === child.length - 1;
        const needsComma = i < entries.length - 1 && isLastLineOfEntry;
        lines.push({
          text: needsComma ? `${line.text},` : line.text,
          tone: line.tone,
          indent: line.indent,
        });
      });
    });
    lines.push({ text: `}`, tone, indent: indentOf(indent) });
    return lines;
  }
  lines.push({ text: `${prefix}${String(value)}`, tone, indent: indentOf(indent) });
  return lines;
}

/** Object where each property may carry its own tone (mixed structures). */
export function linesForKeyedObject(
  obj: Record<string, unknown>,
  indent: number,
  toneForKey: (key: string, value: unknown) => InspectorTone
): InspectorLine[] {
  const entries = Object.entries(obj);
  if (entries.length === 0) {
    return [{ text: '{}', tone: 'ink', indent: indentOf(indent) }];
  }
  const lines: InspectorLine[] = [{ text: '{', tone: 'ink', indent: indentOf(indent) }];
  entries.forEach(([k, v], i) => {
    const tone = toneForKey(k, v);
    const child = linesForJson(v, indent + 1, tone, k);
    child.forEach((line, li) => {
      const isLast = li === child.length - 1;
      const needsComma = i < entries.length - 1 && isLast;
      lines.push({
        text: needsComma ? `${line.text},` : line.text,
        tone: line.tone,
        indent: line.indent,
      });
    });
  });
  lines.push({ text: '}', tone: 'ink', indent: indentOf(indent) });
  return lines;
}
