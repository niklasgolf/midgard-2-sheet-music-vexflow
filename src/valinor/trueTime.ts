import { Fraction, Metrics } from '../midgard/engine';
import type { EasyScoreComposition, EasyScoreCompositionSpec } from '../midgard/engine/easyscore/composition';
import { Tables } from '../midgard/engine/tables';
import { durationQuartersFromMeter } from '../midgard/specialStaff/trueTime';

const MEASURE_EDGE_PADDING = 17;

export function prepareTrueTime(
  score: EasyScoreComposition,
  staves: EasyScoreCompositionSpec['staves']
): void {
  const treble = staves[0];
  let meter = treble.time ?? '4/4';
  score.systems.forEach((system, index) => {
    const measure = treble.measures[index];
    meter = measure.time ?? meter;
    const fullTicks = durationQuartersFromMeter(meter) * Tables.RESOLUTION / 4;
    // Keep an anacrusis full-width and place its notes at the end of the bar.
    const pickupTicks = index === 0 && measure.span && typeof measure.span === 'string'
      ? Math.max(0, fullTicks - durationQuartersFromMeter(measure.span) * Tables.RESOLUTION / 4)
      : 0;
    system.positionTicks = () => {
      const voices = system.getVoices();
      const stave = system.getStaves()[0];
      const origin = stave.getX() + MEASURE_EDGE_PADDING;
      const extent = stave.getWidth() - 2 * MEASURE_EDGE_PADDING;
      const tickOrigin = stave.getNoteStartX() + Metrics.get('Stave.padding', 0);
      for (const voice of voices) {
        const elapsed = new Fraction(pickupTicks, 1);
        for (const item of voice.getTickables()) {
          if (item.shouldIgnoreTicks()) continue;
          item.checkTickContext().setX(origin + elapsed.value() / fullTicks * extent - tickOrigin);
          elapsed.add(item.getTicks());
        }
      }
    };
  });
}
