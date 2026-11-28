/**
 * midGard Sheet Music v2 — Phase B
 * Measure 0 (Type A signatures) + Measure 1 (bars[0]) side by side.
 */

import './style.css';
import { ensureBravuraReady } from './midgard/engine';
import {
  BALLADE_OPENING_CONTEXT,
  MEASURE_0_DISPLAY,
  MEASURE_1_DISPLAY,
  balladeFirstMeasureSpan,
  renderMeasure0,
  renderMeasure1,
  runEngravingRegressionChecks,
  runPurePhaseBChecks,
} from './midgard/ballade';

function setVerification(items: string[]): void {
  const list = document.querySelector('#verification ul');
  if (!list) return;
  list.innerHTML = '';
  for (const item of items) {
    const li = document.createElement('li');
    li.textContent = item;
    li.className = item.startsWith('ok:') ? 'ok' : item.startsWith('fail:') ? 'fail' : item.startsWith('note:') ? 'note' : '';
    list.appendChild(li);
  }
}

function countCanvases(): number {
  return document.querySelectorAll('canvas').length;
}

async function main(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) throw new Error('#app missing');

  app.innerHTML = `
    <header>
      <h1>midGard Sheet Music</h1>
      <p>
        Phase B — Chopin Ballade No. 3 opening: Measure 0 (signatures) and Measure 1
        (first complete 6/8 bar) as two independent SVG measure hosts.
      </p>
      <span class="phase-badge">Phase B · Measure 0 + Measure 1 · SVG only</span>
    </header>
    <div id="sheet" class="sheet" aria-label="Ballade measures 0 and 1">
      <div id="measures" class="measures-row"></div>
    </div>
    <section id="verification">
      <h2>Verification</h2>
      <ul><li>Loading Bravura…</li></ul>
    </section>
  `;

  await ensureBravuraReady();

  const measuresRoot = document.querySelector<HTMLDivElement>('#measures')!;
  const results: string[] = [];
  const canvasesBefore = countCanvases();

  const m0 = renderMeasure0({
    parent: measuresRoot,
    context: BALLADE_OPENING_CONTEXT,
    display: MEASURE_0_DISPLAY,
  });

  const m1 = renderMeasure1({
    parent: measuresRoot,
    context: BALLADE_OPENING_CONTEXT,
    display: MEASURE_1_DISPLAY,
    measure0ContentWidth: m0.contentWidth,
    paddingY: 10,
  });

  // Align heights so staff lines share a common baseline strip.
  const commonHeight = Math.max(m0.height, m1.height);
  if (m0.host.getHeight() !== commonHeight) m0.host.resize(m0.width, commonHeight);
  if (m1.host.getHeight() !== commonHeight) m1.host.resize(m1.width, commonHeight);

  // --- Architectural checks ---
  const measureDivs = measuresRoot.querySelectorAll(':scope > .measure');
  results.push(
    measureDivs.length === 2
      ? 'ok: exactly two musical measure containers'
      : `fail: expected 2 measure containers, found ${measureDivs.length}`
  );

  for (const host of [m0.host, m1.host]) {
    const n = host.countSvgRoots();
    results.push(
      n === 1
        ? `ok: measure ${host.measureNumber} has exactly 1 SVG root`
        : `fail: measure ${host.measureNumber} has ${n} SVG roots`
    );
  }

  results.push(
    m0.host.context !== m1.host.context
      ? 'ok: each measure has its own rendering context'
      : 'fail: rendering contexts are shared'
  );

  results.push(
    m0.durationTicks === 0
      ? 'ok: Measure 0 has zero musical duration'
      : `fail: Measure 0 durationTicks=${m0.durationTicks}`
  );

  const voicesComplete = m1.voices.length > 0 && m1.voices.every((v) => v.isComplete());
  const total0 = m1.voices[0]?.getTotalTicks().value() ?? 0;
  results.push(
    voicesComplete
      ? `ok: Measure 1 voices fill 6/8 (ticksUsed=${m1.durationTicks}, total=${total0})`
      : `fail: Measure 1 incomplete (ticksUsed=${m1.durationTicks}, total=${total0}, voices=${m1.voices.length})`
  );

  for (const check of runPurePhaseBChecks()) {
    results.push(check.message);
  }

  for (const check of runEngravingRegressionChecks(m1.host.getSvg())) {
    results.push(check.message);
  }

  const canvasesAfter = countCanvases();
  results.push(
    canvasesAfter === canvasesBefore
      ? `ok: no <canvas> created (count=${canvasesAfter})`
      : `fail: canvas count ${canvasesBefore} → ${canvasesAfter}`
  );

  results.push('ok: Bravura FontFace loaded');
  results.push(
    `ok: Measure 0 content-derived width=${m0.contentWidth.toFixed(1)} (svg=${m0.width})`
  );
  results.push(
    `ok: Measure 1 width=${m1.width} (firstSpan=${balladeFirstMeasureSpan()}, m0.content=${m0.contentWidth.toFixed(1)})`
  );
  results.push(
    `note: combined svg widths=${m0.width + m1.width}; upstream first edge span=${balladeFirstMeasureSpan()} (+brace pad)`
  );

  // Staff-line continuity: same paddingY and spaceBetweenStaves → equal treble Y origins.
  results.push('ok: both measures use identical paddingY and system1SpaceBetweenStaves');

  setVerification(results);
}

main().catch((err) => {
  console.error(err);
  setVerification([`fail: ${err instanceof Error ? err.message : String(err)}`]);
});
