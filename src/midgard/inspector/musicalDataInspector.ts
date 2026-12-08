/**
 * Musical Data Inspector — tabbed panels locked to musical row heights.
 * Sheet music is dimensionally authoritative; inspector never pushes row size.
 */

import {
  buildMidgardVerticalA4Column,
  buildTraditionalA4ColumnFromPageRanges,
  songUsesA4Portrait,
  type MidgardLayoutOverflow,
  type SizedMeasure,
  type TraditionalPageFitIssue,
} from '../layout/a4Pages';
import { songSupportsMidgardSpecialStaff } from '../song/capabilities';
import { activeMeasureRows } from '../song/measureRows';
import type { Song } from '../song/types';
import type { TitleSpaceBlocks } from '../ui/titleSpaceControl';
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
  /**
   * Re-pack midGard vertical A4 pages with a new title-space setting (layout only).
   * No-op when the Song is not on A4 midGard pages.
   */
  reflowMidgardTitleSpace(blocks: TitleSpaceBlocks): void;
  /** Current midGard A4 page metas / overflows after last pack (null if not A4 midGard). */
  getMidgardA4Snapshot(): {
    pageCount: number;
    pageRanges: string[];
    /** Ordered measure ids per page (authoritative for traditional sync). */
    pageMeasureIds: number[][];
    titleSpaceBlocks: number;
    titleBlocksOnPage1: number;
    measureOrder: number[];
    overflows: MidgardLayoutOverflow[];
    traditionalFitIssues: TraditionalPageFitIssue[];
  } | null;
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
  /** Blank title-space blocks on midGard page 1 left (0–4). Default 2 for A4 Étude. */
  titleSpaceBlocks?: TitleSpaceBlocks;
}): MusicalDataInspectorResult {
  const { workspace, engravedParent, song, engravedMeasureNumbers } = options;
  let titleSpaceBlocks: TitleSpaceBlocks = options.titleSpaceBlocks ?? 2;
  const useA4 = songUsesA4Portrait(song);
  const musicRows = [...engravedParent.querySelectorAll<HTMLElement>(':scope > .measures-row')];
  const activeRows = activeMeasureRows(song.header.measureRows, [...engravedMeasureNumbers]);

  if (!useA4 && musicRows.length !== activeRows.length) {
    throw new Error(
      `Workspace row mismatch: music=${musicRows.length} plan=${activeRows.length}`
    );
  }

  const selection = createMeasureSelection(
    (useA4 ? engravedMeasureNumbers[0] : activeRows[0]?.[0]) ?? null
  );
  const sharedEl = renderSharedCard(song);
  const showSpecialStaff = songSupportsMidgardSpecialStaff(song);
  const specialStaff = showSpecialStaff
    ? createSpecialStaffPanel(song, engravedMeasureNumbers)
    : null;

  if (!useA4 && specialStaff && specialStaff.rows.length !== activeRows.length) {
    throw new Error(
      `Special Staff row mismatch: special=${specialStaff.rows.length} plan=${activeRows.length}`
    );
  }

  const scoreStack = document.createElement('div');
  scoreStack.className = 'workspace-score-stack';
  scoreStack.setAttribute(
    'aria-label',
    useA4
      ? 'midGard and traditional A4 pages'
      : showSpecialStaff
        ? 'midGard and traditional score rows'
        : 'Traditional score rows'
  );
  if (!showSpecialStaff) {
    scoreStack.classList.add('workspace-score-stack--traditional-only');
  }
  if (useA4) {
    scoreStack.classList.add('workspace-score-stack--a4');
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

  let reflowMidgardTitleSpaceImpl: (blocks: TitleSpaceBlocks) => void = () => {
    /* no-op when not A4 midGard */
  };
  let getMidgardA4SnapshotImpl: MusicalDataInspectorResult['getMidgardA4Snapshot'] = () => null;

  if (useA4) {
    // Collect traditionally engraved measure DIVs (already width-packed into rows).
    const tradSized = engravedMeasureNumbers.map((n) => {
      const el = engravedParent.querySelector<HTMLElement>(`.measure[data-measure="${n}"]`);
      if (!el) throw new Error(`A4 layout: missing traditional measure ${n}`);
      const width = Number(el.dataset.engravedWidth) || 120;
      const height = Number(el.dataset.engravedHeight) || 80;
      return { measureNumber: n, width, height, element: el };
    });

    const midSized: SizedMeasure[] =
      specialStaff?.rows.map((row) => {
        const n = row.measureNumbers[0]!;
        const minHost = row.minimizedVersionEl.querySelector<HTMLElement>(
          `.special-staff-measure[data-special-measure="${n}"]`
        );
        const fullHost = row.fullVersionEl.querySelector<HTMLElement>(
          `.special-staff-measure[data-special-measure="${n}"]`
        );
        if (!minHost && !fullHost) throw new Error(`A4 layout: missing midGard measure ${n}`);
        // Keep both versions together so Maximized staff toggle still works.
        const wrap = document.createElement('div');
        wrap.className = 'special-staff-row a4-special-measure-host';
        wrap.dataset.rowIndex = String(row.rowIndex);
        const measuresRoot = row.el.querySelector('.special-staff-measures');
        if (measuresRoot) wrap.appendChild(measuresRoot);
        else wrap.appendChild(row.el);
        const width =
          Number(minHost?.dataset.engravedWidth) ||
          Number(fullHost?.dataset.engravedWidth) ||
          120;
        const heightMin = Number(minHost?.dataset.engravedHeight) || 80;
        const heightFull = Number(fullHost?.dataset.engravedHeight) || heightMin;
        const heightMax = Math.max(heightMin, heightFull);
        // Place each staff version into the full-height frame so absolute pitches share Y
        // before the 90° CW rotation (minimized crops groups via yOffset).
        const fullYOff = Number(fullHost?.dataset.yOffset) || 0;
        const fullTopPad = Number(fullHost?.dataset.topPad) || 0;
        const versionHosts: HTMLElement[] = [fullHost, minHost].filter(
          (h): h is HTMLElement => h != null
        );
        for (const host of versionHosts) {
          const yOff = Number(host.dataset.yOffset) || 0;
          const topPad = Number(host.dataset.topPad) || 0;
          const shiftY = fullYOff + fullTopPad - (yOff + topPad);
          host.style.position = 'absolute';
          host.style.left = '0';
          host.style.top = `${shiftY}px`;
        }
        if (measuresRoot instanceof HTMLElement) {
          measuresRoot.style.position = 'relative';
          measuresRoot.style.width = `${width}px`;
          measuresRoot.style.height = `${heightMax}px`;
        }
        return {
          measureNumber: n,
          width,
          height: heightMin,
          heightMax,
          // Pitch frame = full staff (yOffset/topPad of full version).
          yOffset: fullYOff,
          topPad: fullTopPad,
          bottomPad: Number(fullHost?.dataset.bottomPad) || 0,
          element: wrap,
        };
      }) ?? [];

    // Kept for title-space reflow without re-engraving.
    let midgardColumnEl: HTMLElement | null = null;
    let traditionalColumnEl: HTMLElement | null = null;
    let lastMidOverflows: MidgardLayoutOverflow[] = [];
    let lastPageRanges: number[][] = [];
    let lastTradFitIssues: TraditionalPageFitIssue[] = [];

    const mountSyncedA4Columns = (blocks: TitleSpaceBlocks) => {
      if (!midSized.length) {
        midgardColumnEl = null;
        traditionalColumnEl = null;
        lastMidOverflows = [];
        lastPageRanges = [];
        lastTradFitIssues = [];
        return null;
      }
      const midBuilt = buildMidgardVerticalA4Column({
        measures: midSized,
        titleSpaceBlocks: blocks,
      });
      const tradBuilt = buildTraditionalA4ColumnFromPageRanges({
        measures: tradSized,
        pageRanges: midBuilt.pageRanges,
      });
      midgardColumnEl = midBuilt.column;
      traditionalColumnEl = tradBuilt.column;
      lastMidOverflows = midBuilt.overflows;
      lastPageRanges = midBuilt.pageRanges.map((r) => [...r]);
      lastTradFitIssues = tradBuilt.fitIssues;
      return { midBuilt, tradBuilt };
    };

    const mounted = mountSyncedA4Columns(titleSpaceBlocks);

    const dual = document.createElement('div');
    dual.className = 'a4-dual-columns';
    if (mounted) {
      dual.appendChild(mounted.midBuilt.column);
      dual.appendChild(mounted.tradBuilt.column);
      dual.dataset.midgardPages = String(mounted.midBuilt.pageCount);
      dual.dataset.traditionalPages = String(mounted.tradBuilt.pageCount);
      if (mounted.midBuilt.overflows.length) {
        dual.dataset.midgardOverflows = String(mounted.midBuilt.overflows.length);
      }
      if (mounted.tradBuilt.fitIssues.length) {
        dual.dataset.traditionalFitIssues = String(mounted.tradBuilt.fitIssues.length);
      }
    } else {
      // No midGard Special Staff — fall back should not happen for A4 Étude.
      dual.dataset.midgardPages = '0';
      dual.dataset.traditionalPages = '0';
    }
    dual.dataset.titleSpaceBlocks = String(titleSpaceBlocks);
    dual.dataset.pageSync = 'midgard';

    const printBar = document.createElement('div');
    printBar.className = 'a4-print-bar app-chrome';
    printBar.innerHTML = `
      <span class="a4-print-label">Print</span>
      <button type="button" class="a4-print-btn" data-print="midgard">midGard pages</button>
      <button type="button" class="a4-print-btn" data-print="traditional">Traditional pages</button>
      <span class="a4-print-hint">midGard portrait · Traditional landscape · outlines hidden when printing</span>
    `;
    printBar.addEventListener('click', (ev) => {
      const btn = (ev.target as Element | null)?.closest?.('button[data-print]') as HTMLElement | null;
      if (!btn) return;
      const which = btn.dataset.print;
      // Keep data-print-notation for the entire print dialog / PDF job.
      // Clearing it after a short timeout re-shows the other notation mid-print.
      const clearPrintNotation = () => {
        delete document.documentElement.dataset.printNotation;
        window.removeEventListener('afterprint', clearPrintNotation);
      };
      window.removeEventListener('afterprint', clearPrintNotation);
      window.addEventListener('afterprint', clearPrintNotation);
      document.documentElement.dataset.printNotation = which ?? '';
      window.print();
    });

    scoreStack.append(printBar, dual);

    reflowMidgardTitleSpaceImpl = (blocks: TitleSpaceBlocks) => {
      titleSpaceBlocks = blocks;
      const prevMid = midgardColumnEl;
      const prevTrad = traditionalColumnEl;
      const built = mountSyncedA4Columns(blocks);
      if (!built) return;
      if (prevMid?.parentElement === dual) {
        dual.replaceChild(built.midBuilt.column, prevMid);
      } else {
        dual.insertBefore(built.midBuilt.column, dual.firstChild);
      }
      if (prevTrad?.parentElement === dual) {
        dual.replaceChild(built.tradBuilt.column, prevTrad);
      } else {
        dual.appendChild(built.tradBuilt.column);
      }
      dual.dataset.midgardPages = String(built.midBuilt.pageCount);
      dual.dataset.traditionalPages = String(built.tradBuilt.pageCount);
      dual.dataset.titleSpaceBlocks = String(blocks);
      if (built.midBuilt.overflows.length) {
        dual.dataset.midgardOverflows = String(built.midBuilt.overflows.length);
      } else {
        delete dual.dataset.midgardOverflows;
      }
      if (built.tradBuilt.fitIssues.length) {
        dual.dataset.traditionalFitIssues = String(built.tradBuilt.fitIssues.length);
      } else {
        delete dual.dataset.traditionalFitIssues;
      }
    };

    getMidgardA4SnapshotImpl = () => {
      const col = midgardColumnEl;
      if (!col) return null;
      const pages = [...col.querySelectorAll(':scope > .a4-page')];
      const pageRanges = pages.map((p) => {
        const meta = p.querySelector('.a4-page-meta')?.textContent?.trim() ?? '';
        return meta;
      });
      const page1Left = pages[0]?.querySelector(
        '.a4-midgard-reading-column--left'
      ) as HTMLElement | null;
      const titleBlocksOnPage1 =
        page1Left?.querySelectorAll(':scope > .a4-title-space-block').length ?? 0;
      // Title blocks must never appear outside page-1 left.
      const measureOrder = [
        ...col.querySelectorAll('.a4-midgard-rotate-slot[data-measure]'),
      ].map((el) => Number((el as HTMLElement).dataset.measure));
      return {
        pageCount: pages.length,
        pageRanges,
        pageMeasureIds: lastPageRanges.map((r) => [...r]),
        titleSpaceBlocks,
        titleBlocksOnPage1,
        measureOrder,
        overflows: [...lastMidOverflows],
        traditionalFitIssues: [...lastTradFitIssues],
      };
    };
  } else {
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
  }

  workspace.replaceChildren();
  // Score stack (midGard | traditional) · Data Inspector.
  workspace.append(scoreStack, inspectorStack);
  engravedParent.replaceChildren();

  function offsetTopWithin(el: HTMLElement, ancestor: HTMLElement): number {
    const a = ancestor.getBoundingClientRect();
    const e = el.getBoundingClientRect();
    return e.top - a.top + ancestor.scrollTop;
  }

  function syncHeights(): void {
    // Traditional sheet-row segments remain dimensionally authoritative (row layout).
    // A4 mode: inspector stacks freely beside the page columns.
    const musicHeight = scoreStack.offsetHeight;
    inspectorStack.style.height = `${musicHeight}px`;
    panelsHost.style.height = `${musicHeight}px`;

    if (useA4) return;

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
    reflowMidgardTitleSpace: reflowMidgardTitleSpaceImpl,
    getMidgardA4Snapshot: getMidgardA4SnapshotImpl,
    dispose() {
      ro.disconnect();
      musicStack.removeEventListener('click', measureClickHandler);
      unsub();
      selection.dispose();
      specialStaff?.dispose();
    },
  };
}
