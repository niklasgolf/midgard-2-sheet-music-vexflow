/**
 * Row staff alignment — permanent development-layout rule.
 *
 * Within one measures-row, every measure SVG must share the same visible treble Y,
 * bass Y, staff spacing and overall height. Widths stay independent (content-driven).
 *
 * Cause of misalignment after fitToContent: each measure picked its own viewBox.minY
 * from local ink. Identical stave user-Y then mapped to different screen offsets.
 *
 * Fix: take the max required space above / below the shared staff band across the row,
 * then apply one shared viewBox.y + height to every measure in that row.
 */

import type { MeasureHost } from '../engine';
import { measureSvgContentBounds } from './measureBounds';

export interface RowVerticalGeometry {
  /** Shared viewBox Y (user coordinates). */
  viewBoxY: number;
  /** Shared SVG / viewBox height in pixels (1:1). */
  height: number;
  /** Tightest content top among measures (before shared expand). */
  contentMinY: number;
  /** Lowest content bottom among measures (before shared expand). */
  contentMaxY: number;
}

export interface RowStaffAlignmentCheck {
  ok: boolean;
  message: string;
  trebleYs: number[];
  bassYs: number[];
  heights: number[];
}

const ALIGN_EPS = 1.0; // px tolerance for rendered staff tops within a row

/**
 * Align all hosts in a row to a shared vertical viewBox geometry.
 * Preserves each measure's independent horizontal content bounds.
 */
export function alignMeasureRowVertically(
  hosts: readonly MeasureHost[],
  marginPx: number = 4
): RowVerticalGeometry {
  if (hosts.length === 0) {
    return { viewBoxY: 0, height: 0, contentMinY: 0, contentMaxY: 0 };
  }

  const margin = Math.max(0, marginPx);
  const extents = hosts.map((host) => {
    const bb = measureSvgContentBounds(host.getSvg());
    if (!bb) {
      return {
        minX: 0,
        maxX: host.getWidth(),
        minY: 0,
        maxY: host.getHeight(),
      };
    }
    return {
      minX: bb.x - margin,
      maxX: bb.x + bb.width + margin,
      minY: bb.y - margin,
      maxY: bb.y + bb.height + margin,
    };
  });

  const sharedMinY = Math.min(...extents.map((e) => e.minY));
  const sharedMaxY = Math.max(...extents.map((e) => e.maxY));
  const height = Math.max(1, Math.ceil(sharedMaxY - sharedMinY));

  for (let i = 0; i < hosts.length; i++) {
    const e = extents[i];
    const width = Math.max(1, Math.ceil(e.maxX - e.minX));
    hosts[i].setContentViewBox(e.minX, sharedMinY, width, height);
  }

  return {
    viewBoxY: sharedMinY,
    height,
    contentMinY: sharedMinY,
    contentMaxY: sharedMaxY,
  };
}

/** Top of a near-horizontal staff line cluster in SVG-local screen pixels (relative to svg top). */
export function measureStaffTopsInSvg(svg: SVGSVGElement): { treble: number; bass: number } | null {
  const svgRect = svg.getBoundingClientRect();
  const lines: { screenY: number; userY: number }[] = [];
  for (const el of svg.querySelectorAll('path, line')) {
    try {
      const br = el.getBoundingClientRect();
      const bb = (el as SVGGraphicsElement).getBBox();
      if (br.height <= 2.5 && bb.width > 40) {
        lines.push({ screenY: br.top - svgRect.top, userY: bb.y });
      }
    } catch {
      /* ignore non-geometry nodes */
    }
  }
  lines.sort((a, b) => a.userY - b.userY);
  if (lines.length < 10) return null;
  return { treble: lines[0].screenY, bass: lines[5].screenY };
}

/**
 * Verify treble tops, bass tops and SVG heights match across measures in one row element.
 */
export function checkRowStaffAlignment(
  rowElement: HTMLElement,
  rowIndex: number,
  epsilon: number = ALIGN_EPS
): RowStaffAlignmentCheck {
  const measures = [...rowElement.querySelectorAll<HTMLElement>(':scope > .measure')];
  const trebleYs: number[] = [];
  const bassYs: number[] = [];
  const heights: number[] = [];

  for (const div of measures) {
    const svg = div.querySelector<SVGSVGElement>(':scope > svg');
    if (!svg) {
      return {
        ok: false,
        message: `fail: row ${rowIndex} measure missing SVG`,
        trebleYs,
        bassYs,
        heights,
      };
    }
    const tops = measureStaffTopsInSvg(svg);
    if (!tops) {
      return {
        ok: false,
        message: `fail: row ${rowIndex} could not locate treble/bass staff lines`,
        trebleYs,
        bassYs,
        heights,
      };
    }
    trebleYs.push(tops.treble);
    bassYs.push(tops.bass);
    heights.push(Number(svg.getAttribute('height')) || svg.getBoundingClientRect().height);
  }

  if (measures.length === 0) {
    return { ok: false, message: `fail: row ${rowIndex} has no measures`, trebleYs, bassYs, heights };
  }

  const spread = (vals: number[]) => Math.max(...vals) - Math.min(...vals);
  const trebleSpread = spread(trebleYs);
  const bassSpread = spread(bassYs);
  const heightSpread = spread(heights);

  const ok = trebleSpread <= epsilon && bassSpread <= epsilon && heightSpread <= epsilon;
  const fmt = (n: number) => n.toFixed(1);
  return {
    ok,
    message: ok
      ? `ok: row ${rowIndex} staff alignment (trebleΔ=${fmt(trebleSpread)} bassΔ=${fmt(bassSpread)} heightΔ=${fmt(heightSpread)}, n=${measures.length})`
      : `fail: row ${rowIndex} staff misaligned (trebleΔ=${fmt(trebleSpread)} bassΔ=${fmt(bassSpread)} heightΔ=${fmt(heightSpread)}; treble=[${trebleYs.map(fmt).join(',')}] bass=[${bassYs.map(fmt).join(',')}])`,
    trebleYs,
    bassYs,
    heights,
  };
}
