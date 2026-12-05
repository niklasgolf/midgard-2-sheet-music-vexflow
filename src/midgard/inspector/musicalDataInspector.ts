/**
 * Musical Data Inspector — tabbed panels locked to musical row heights.
 * Sheet music is dimensionally authoritative; inspector never pushes row size.
 */

import { songSupportsMidgardSpecialStaff } from '../song/capabilities';
import { activeMeasureRows } from '../song/measureRows';
import type { Song } from '../song/types';
import {
  collectMeasureData,
  collectSharedData,
  type MeasureInspectorModel,
} from './collectMeasureData';
import type { InspectorLine } from './formatJson';
import {
  createMeasureSelection,
  type MeasureSelectionController,
} from './measureSelection';
import { createSpecialStaffPanel, type SpecialStaffPanel } from '../specialStaff';

export interface RowInspectorPanel {
  rowIndex: number;
  measureNumbers: number[];
  el: HTMLElement;
  getSelectedMeasure(): number;
  /** Update tab + body only (no selection event). */
  showMeasure(measureNumber: number): void;
  /** User/tab selection — notifies shared MeasureSelectionController. */
  selectMeasure(measureNumber: number): void;
}

export interface MusicalDataInspectorResult {
  /** Null when the Song cannot yet use the chromatic Special Staff (e.g. Type B). */
  specialStaff: SpecialStaffPanel | null;
  /** Paired midGard + traditional rows (dimensionally driven by traditional segments). */
  scoreStack: HTMLElement;
  musicStack: HTMLElement;
  inspectorStack: HTMLElement;
  panels: RowInspectorPanel[];
  /** Flat list of every measure number shown in tabs (for verification). */
  measureNumbers: number[];
  selection: MeasureSelectionController;
  sharedEl: HTMLElement;
  /** Disconnect observers / listeners. */
  dispose(): void;
  /** Re-sync panel tops/heights from music rows (e.g. after frames toggle). */
  syncHeights(): void;
}

function toneClass(tone: InspectorLine['tone']): string {
  if (tone === 'omitted') return 'inspector-omitted';
  if (tone === 'structural') return 'inspector-structural';
  return 'inspector-ink';
}

function linesToPlainText(lines: InspectorLine[]): string {
  return lines.map((l) => `${'  '.repeat(l.indent)}${l.text}`).join('\n');
}

function renderLines(parent: HTMLElement, lines: InspectorLine[]): void {
  const pre = document.createElement('pre');
  pre.className = 'inspector-pre';
  for (const line of lines) {
    const row = document.createElement('div');
    row.className = `inspector-line ${toneClass(line.tone)}`;
    row.style.paddingLeft = `${line.indent * 0.85}rem`;
    row.textContent = line.text.length ? line.text : ' ';
    pre.appendChild(row);
  }
  parent.appendChild(pre);
}

function renderSharedCard(song: Song): HTMLElement {
  const card = document.createElement('details');
  card.className = 'inspector-shared';
  card.setAttribute('aria-label', 'Shared song data');

  const summary = document.createElement('summary');
  summary.className = 'inspector-shared-summary';
  summary.textContent = 'Shared data';
  card.appendChild(summary);

  const body = document.createElement('div');
  body.className = 'inspector-shared-body';
  const note = document.createElement('p');
  note.className = 'inspector-shared-note';
  note.textContent =
    'Catalogue, composition policies, and layout hints — not owned by a single measure.';
  body.appendChild(note);
  renderLines(body, collectSharedData(song).lines);
  card.appendChild(body);
  return card;
}

function buildRowPanel(
  song: Song,
  rowIndex: number,
  measureNumbers: number[],
  selection: MeasureSelectionController
): RowInspectorPanel {
  const el = document.createElement('section');
  el.className = 'inspector-panel';
  el.dataset.rowIndex = String(rowIndex);
  el.dataset.measureNumbers = measureNumbers.join(',');
  el.setAttribute('role', 'region');
  el.setAttribute(
    'aria-label',
    measureNumbers.length === 1
      ? `Data inspector Measure ${measureNumbers[0]}`
      : `Data inspector Measures ${measureNumbers[0]}–${measureNumbers[measureNumbers.length - 1]}`
  );

  let selected = measureNumbers[0]!;
  const models = new Map<number, MeasureInspectorModel>();
  for (const n of measureNumbers) {
    models.set(n, collectMeasureData(song, n));
  }

  const chrome = document.createElement('div');
  chrome.className = 'inspector-panel-chrome';

  const tablist = document.createElement('div');
  tablist.className = 'inspector-tabs';
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', `Measures in row ${rowIndex + 1}`);

  const headingRow = document.createElement('div');
  headingRow.className = 'inspector-heading-row';

  const heading = document.createElement('h3');
  heading.className = 'inspector-panel-title';
  heading.id = `inspector-title-r${rowIndex}`;

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'inspector-copy-btn';
  copyBtn.textContent = 'Copy';
  copyBtn.title = 'Copy selected measure data';

  headingRow.append(heading, copyBtn);

  const scroll = document.createElement('div');
  scroll.className = 'inspector-scroll';
  scroll.setAttribute('role', 'tabpanel');
  scroll.setAttribute('aria-labelledby', heading.id);

  const tabButtons = new Map<number, HTMLButtonElement>();

  function showMeasure(measureNumber: number): void {
    if (!measureNumbers.includes(measureNumber)) return;
    selected = measureNumber;
    const model = models.get(measureNumber)!;
    heading.textContent = `Measure ${measureNumber}`;
    scroll.replaceChildren();
    renderLines(scroll, model.lines);
    for (const [n, btn] of tabButtons) {
      const on = n === measureNumber;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
    }
  }

  function selectMeasure(measureNumber: number): void {
    if (!measureNumbers.includes(measureNumber)) return;
    showMeasure(measureNumber);
    selection.select(measureNumber, 'inspector-tab');
  }

  for (const n of measureNumbers) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'inspector-tab';
    btn.setAttribute('role', 'tab');
    btn.dataset.measure = String(n);
    btn.textContent = `M${n}`;
    btn.addEventListener('click', () => selectMeasure(n));
    tablist.appendChild(btn);
    tabButtons.set(n, btn);
  }

  copyBtn.addEventListener('click', async () => {
    const model = models.get(selected);
    if (!model) return;
    const text = linesToPlainText(model.lines);
    try {
      await navigator.clipboard.writeText(text);
      copyBtn.textContent = 'Copied';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1200);
    } catch {
      copyBtn.textContent = 'Failed';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1200);
    }
  });

  chrome.append(tablist, headingRow);
  el.append(chrome, scroll);
  showMeasure(selected);

  return {
    rowIndex,
    measureNumbers,
    el,
    getSelectedMeasure: () => selected,
    showMeasure,
    selectMeasure,
  };
}

/**
 * Mount music + tabbed inspector. Music stack sizes itself; inspector panels
 * are absolutely positioned to match each musical row’s top/height.
 */
export function mountScoreWorkspace(options: {
  workspace: HTMLElement;
  engravedParent: HTMLElement;
  song: Song;
  engravedMeasureNumbers: readonly number[];
}): MusicalDataInspectorResult {
  const { workspace, engravedParent, song, engravedMeasureNumbers } = options;
  const musicRows = [...engravedParent.querySelectorAll<HTMLElement>(':scope > .measures-row')];
  const activeRows = activeMeasureRows(song.header.measureRows, [...engravedMeasureNumbers]);

  if (musicRows.length !== activeRows.length) {
    throw new Error(
      `Workspace row mismatch: music=${musicRows.length} plan=${activeRows.length}`
    );
  }

  const selection = createMeasureSelection(activeRows[0]?.[0] ?? null);
  const sharedEl = renderSharedCard(song);
  const showSpecialStaff = songSupportsMidgardSpecialStaff(song);
  const specialStaff = showSpecialStaff
    ? createSpecialStaffPanel(song, engravedMeasureNumbers)
    : null;

  if (specialStaff && specialStaff.rows.length !== activeRows.length) {
    throw new Error(
      `Special Staff row mismatch: special=${specialStaff.rows.length} plan=${activeRows.length}`
    );
  }

  const scoreStack = document.createElement('div');
  scoreStack.className = 'workspace-score-stack';
  scoreStack.setAttribute(
    'aria-label',
    showSpecialStaff ? 'midGard and traditional score rows' : 'Traditional score rows'
  );
  if (!showSpecialStaff) {
    scoreStack.classList.add('workspace-score-stack--traditional-only');
  }

  // Compat alias: musicStack points at scoreStack so existing callers keep working.
  const musicStack = scoreStack;
  musicStack.classList.add('workspace-music-stack');

  const inspectorStack = document.createElement('div');
  inspectorStack.className = 'workspace-inspector-stack';
  inspectorStack.setAttribute('aria-label', 'Musical data inspector');

  const panelsHost = document.createElement('div');
  panelsHost.className = 'inspector-panels-host';

  const panels: RowInspectorPanel[] = [];
  const measureNumbers: number[] = [];

  activeRows.forEach((numbers, i) => {
    const panel = buildRowPanel(song, i, numbers, selection);
    panels.push(panel);
    measureNumbers.push(...numbers);
    panelsHost.appendChild(panel.el);
  });

  inspectorStack.append(sharedEl, panelsHost);

  const segmentEls: HTMLElement[] = [];
  activeRows.forEach((numbers, i) => {
    const scoreRow = document.createElement('div');
    scoreRow.className = 'score-row';
    scoreRow.dataset.rowIndex = String(i);
    scoreRow.setAttribute(
      'aria-label',
      `Score row ${i + 1}: measures ${numbers.join(', ')}`
    );

    const seg = document.createElement('div');
    seg.className = 'sheet-row-segment';
    const musicRow = musicRows[i];
    if (!musicRow) {
      throw new Error(`Missing traditional measures-row for plan row ${i}`);
    }
    seg.appendChild(musicRow);
    segmentEls.push(seg);

    if (specialStaff) {
      const specialRow = specialStaff.rows[i]!;
      // Detach from standalone panel wrapper; mount beside this traditional row.
      specialRow.el.remove();
      scoreRow.append(specialRow.el, seg);
    } else {
      scoreRow.append(seg);
    }
    scoreStack.appendChild(scoreRow);
  });

  workspace.replaceChildren();
  // Score stack (midGard | traditional per row) · Data Inspector.
  workspace.append(scoreStack, inspectorStack);
  engravedParent.replaceChildren();

  function offsetTopWithin(el: HTMLElement, ancestor: HTMLElement): number {
    const a = ancestor.getBoundingClientRect();
    const e = el.getBoundingClientRect();
    return e.top - a.top + ancestor.scrollTop;
  }

  function syncHeights(): void {
    // Traditional sheet-row segments remain dimensionally authoritative.
    const musicHeight = scoreStack.offsetHeight;
    inspectorStack.style.height = `${musicHeight}px`;
    panelsHost.style.height = `${musicHeight}px`;

    segmentEls.forEach((seg, i) => {
      const panel = panels[i];
      if (!panel) return;
      panel.el.style.top = `${offsetTopWithin(seg, scoreStack)}px`;
      panel.el.style.height = `${seg.offsetHeight}px`;
    });
  }

  const ro = new ResizeObserver(() => {
    syncHeights();
  });
  ro.observe(scoreStack);
  for (const seg of segmentEls) ro.observe(seg);

  // Measure click → select tab (no re-engrave).
  const measureClickHandler = (ev: Event) => {
    const target = ev.target as Element | null;
    const measureEl = target?.closest?.('.measure') as HTMLElement | null;
    if (!measureEl || !musicStack.contains(measureEl)) return;
    const raw = measureEl.dataset.measure ?? measureEl.getAttribute('data-measure');
    if (raw == null) return;
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    selection.select(n, 'measure-click');
  };
  musicStack.addEventListener('click', measureClickHandler);

  // Highlight musical measure + keep the owning row’s tab in sync (no SVG rebuild).
  const unsub = selection.subscribe((n) => {
    for (const m of musicStack.querySelectorAll('.measure.is-inspector-selected')) {
      m.classList.remove('is-inspector-selected');
    }
    if (n == null) return;
    const el = musicStack.querySelector(`.measure[data-measure="${n}"]`);
    el?.classList.add('is-inspector-selected');
    const panel = panels.find((p) => p.measureNumbers.includes(n));
    if (panel && panel.getSelectedMeasure() !== n) {
      panel.showMeasure(n);
    }
  });

  // Initial selection: first measure of first row (each panel already shows its first tab).
  const initial = activeRows[0]?.[0];
  if (initial !== undefined) {
    selection.select(initial, 'programmatic');
  }

  // Double rAF so layout (including fonts) settles before first sync.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => syncHeights());
  });

  return {
    specialStaff,
    scoreStack,
    musicStack,
    inspectorStack,
    panels,
    measureNumbers,
    selection,
    sharedEl,
    syncHeights,
    dispose() {
      ro.disconnect();
      musicStack.removeEventListener('click', measureClickHandler);
      unsub();
      selection.dispose();
      specialStaff?.dispose();
    },
  };
}
