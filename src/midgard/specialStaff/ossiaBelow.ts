/**
 * Relocate traditional inline ossia blocks immediately below the midGard staff.
 * Preserves notation system, scale, content, and horizontal X — only shifts Y.
 */

import { MIDGARD_STAFF_HEIGHT, midgardStaffBottom } from './geometry';

export interface RelocateOssiaResult {
  /** Extra pixels needed below staffHeight so the ossia is fully visible. */
  bottomPad: number;
  moved: number;
}

function parseScale(transform: string | null): number {
  if (!transform) return 1;
  const m = /scale\(\s*([\d.\-]+)/i.exec(transform);
  return m ? Number(m[1]) : 1;
}

function parseTranslateY(transform: string | null): number {
  if (!transform) return 0;
  const m = /translate\(\s*([\d.\-]+)[,\s]+([\d.\-]+)/i.exec(transform);
  return m ? Number(m[2]) : 0;
}

/** Tight ink box of ossia children in the group's local (pre-transform) space. */
function localInkBox(g: SVGGraphicsElement): { y0: number; y1: number } | null {
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const text of g.querySelectorAll('text')) {
    const y = Number(text.getAttribute('y'));
    const fs = parseFloat(text.getAttribute('font-size') || '21');
    const half = Math.max(5, (Number.isFinite(fs) ? fs : 21) * 0.5);
    if (Number.isFinite(y)) {
      y0 = Math.min(y0, y - half);
      y1 = Math.max(y1, y + half);
    } else {
      try {
        const bb = (text as SVGGraphicsElement).getBBox();
        y0 = Math.min(y0, bb.y);
        y1 = Math.max(y1, bb.y + Math.min(bb.height, half * 2));
      } catch {
        /* ignore */
      }
    }
  }
  for (const path of g.querySelectorAll('path')) {
    try {
      const bb = (path as SVGGraphicsElement).getBBox();
      if (bb.height > 0 || bb.width > 0) {
        y0 = Math.min(y0, bb.y);
        y1 = Math.max(y1, bb.y + bb.height);
      }
    } catch {
      /* ignore */
    }
  }
  // Stave lines inside the scaled system.
  for (const line of g.querySelectorAll('line')) {
    const ly = Number(line.getAttribute('y1'));
    if (Number.isFinite(ly)) {
      y0 = Math.min(y0, ly);
      y1 = Math.max(y1, ly);
    }
  }
  for (const path of g.querySelectorAll('.vf-stave path, path')) {
    const d = path.getAttribute('d') ?? '';
    const m = /M[\d.\-]+\s+([\d.\-]+)/.exec(d);
    if (m) {
      const ly = Number(m[1]);
      y0 = Math.min(y0, ly);
      y1 = Math.max(y1, ly);
    }
  }
  if (!Number.isFinite(y0) || !Number.isFinite(y1)) return null;
  return { y0, y1 };
}

/**
 * Move every `vf-inline-ossia` group so its visual top sits just below the lowest
 * midGard staff line. Returns the bottom padding required for the row.
 */
export function relocateMidgardOssiasBelow(
  svg: SVGSVGElement,
  options?: { gap?: number; staffBottom?: number; staffHeight?: number }
): RelocateOssiaResult {
  const gap = options?.gap ?? 10;
  const staffBottom = options?.staffBottom ?? midgardStaffBottom();
  const staffHeight = options?.staffHeight ?? MIDGARD_STAFF_HEIGHT;
  const targetTop = staffBottom + gap;

  let bottomPad = 0;
  let moved = 0;

  const groups = [
    ...svg.querySelectorAll('g.vf-inline-ossia'),
    ...svg.querySelectorAll('g[class*="inline-ossia"]'),
  ];
  const seen = new Set<Element>();
  for (const raw of groups) {
    if (seen.has(raw)) continue;
    seen.add(raw);
    if (!(raw instanceof SVGGraphicsElement)) continue;

    const scale = parseScale(raw.getAttribute('transform'));
    // Always recompute from local ink (idempotent even if already flagged).
    const ink = localInkBox(raw);
    if (!ink) continue;

    // Visual top of local ink under translate(ty) scale(s): ink.y0 * s + ty
    const nextTy = targetTop - ink.y0 * scale;
    raw.setAttribute('transform', `translate(0 ${nextTy.toFixed(3)}) scale(${scale})`);
    raw.setAttribute('data-midgard-ossia-below', 'true');
    moved++;

    const visualBottom = ink.y1 * scale + nextTy;
    bottomPad = Math.max(bottomPad, Math.max(0, visualBottom - staffHeight + 6));
  }

  return { bottomPad, moved };
}
