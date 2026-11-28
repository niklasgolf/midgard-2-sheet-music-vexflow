/**
 * HTML measure-row layout driven by Song.header.measureRows.
 * ONE MEASURE = ONE DIV = ONE SVG remains unchanged.
 */

/**
 * Re-parent measure DIVs into `.measures-row` groups according to an active row plan.
 * `rowPlan` should already be filtered to engraved measure numbers only.
 */
export function layoutMeasureRows(
  container: HTMLElement,
  rowPlan: number[][],
  measureByNumber: Map<number, HTMLElement>
): HTMLElement[] {
  container.replaceChildren();
  const rows: HTMLElement[] = [];

  for (const numbers of rowPlan) {
    const row = document.createElement('div');
    row.className = 'measures-row';
    row.setAttribute('role', 'group');
    const first = numbers[0];
    const last = numbers[numbers.length - 1];
    row.setAttribute(
      'aria-label',
      numbers.length === 1 ? `Measure ${first}` : `Measures ${first}–${last}`
    );
    row.dataset.measureNumbers = numbers.join(',');

    for (const n of numbers) {
      const el = measureByNumber.get(n);
      if (!el) {
        throw new Error(`layoutMeasureRows: missing measure element for ${n}`);
      }
      row.appendChild(el);
    }

    container.appendChild(row);
    rows.push(row);
  }

  return rows;
}
