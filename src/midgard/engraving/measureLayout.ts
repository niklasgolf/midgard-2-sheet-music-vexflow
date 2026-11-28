/**
 * Development layout: exactly three measure DIVs per row (HTML wrappers only).
 * ONE MEASURE = ONE DIV = ONE SVG remains unchanged.
 */

/** Fixed development standard — not responsive to viewport width. */
export const MEASURES_PER_ROW = 3;

/**
 * Re-parent measure DIVs into `.measures-row` groups of MEASURES_PER_ROW.
 * Last row may contain fewer than three when measures remain.
 */
export function layoutMeasureRows(
  container: HTMLElement,
  measureElements: HTMLElement[],
  perRow: number = MEASURES_PER_ROW
): HTMLElement[] {
  container.replaceChildren();
  const rows: HTMLElement[] = [];
  for (let i = 0; i < measureElements.length; i += perRow) {
    const row = document.createElement('div');
    row.className = 'measures-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `Measures ${i}–${Math.min(i + perRow - 1, measureElements.length - 1)}`);
    for (const el of measureElements.slice(i, i + perRow)) {
      row.appendChild(el);
    }
    container.appendChild(row);
    rows.push(row);
  }
  return rows;
}
