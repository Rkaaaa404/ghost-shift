import { memo, useId, useState } from 'react';
import { WITNESS_NAMES } from '../../../engine';
import type { Witness } from '../../../sim';
import { PinControl } from '../../components/PinControl';
import { copy } from '../../copy';
import type { LedgerIndex } from '../../data/ledger-index';
import { SIGNAL_AXES, bandStatus } from '../../panels/charts/axes';
import type { ChartCode, TrendCode } from '../../panels/charts/axes';
import { SignalChart } from '../../panels/charts/SignalChart';
import { TrendChart } from '../../panels/charts/TrendChart';
import { TermButton } from '../../onboarding/TermButton';
import { plainRange, plainReading } from './plain-format';

/** The witness that owns each charted signal (register-map.md). */
export const MACHINE_WITNESS: Readonly<Record<ChartCode, Witness>> = {
  CUR: 'drive',
  TMP: 'stator',
  SPD: 'belt',
  VIB: 'bearing',
};

/** Glossary terms shown beside the card title. */
const CARD_TERMS: Readonly<Record<ChartCode, readonly string[]>> = {
  CUR: ['motor current'],
  TMP: ['winding temperature'],
  SPD: ['rpm'],
  VIB: ['vibration'],
};

const BAND_GLYPH = { normal: '●', above: '▲', below: '▼' } as const;

function isTrend(code: ChartCode): code is TrendCode {
  return code === 'TMP' || code === 'VIB';
}

/**
 * One machine on the Machines page (9.1, 9.2, 9.4, 9.7, 9.8): the plain name,
 * the witness, the reading in words with a shape for its band, the normal
 * range, a sparkline, a Pin for the sample at the Cursor and an Ask button.
 * Everything comes from entries with t <= cursor.
 */
export const MachineCard = memo(function MachineCard({
  code,
  cursor,
  index,
  onAsk,
}: {
  code: ChartCode;
  cursor: number;
  index: LedgerIndex;
  /** Shows the Ask button only when given. */
  onAsk?: ((witness: Witness) => void) | undefined;
}): React.JSX.Element {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const readingId = `${baseId}-reading`;
  const [trendOpen, setTrendOpen] = useState(false);
  const witness = MACHINE_WITNESS[code];
  const name = WITNESS_NAMES[witness];
  const sample = index.sampleAt(code, cursor);
  const status =
    sample === undefined
      ? null
      : bandStatus(sample.raw, SIGNAL_AXES[code].band);
  return (
    <article className="gs-machine-card" aria-labelledby={titleId}>
      <h3 id={titleId} className="gs-machine-title">
        {copy.machines.name[code]}
        {(CARD_TERMS[code] ?? []).map((term) => (
          <TermButton key={term} term={term} />
        ))}
      </h3>
      <p className="gs-muted">{name}</p>
      {sample === undefined || status === null ? null : (
        <p id={readingId} className="gs-reading gs-mono">
          <span aria-hidden="true">{BAND_GLYPH[status]}</span>{' '}
          {plainReading(code, sample.raw)}
        </p>
      )}
      <p className="gs-muted">{plainRange(code)}</p>
      <SignalChart
        code={code}
        cursor={cursor}
        index={index}
        variant="sparkline"
        labelledBy={`${titleId} ${readingId}`}
      />
      <div className="gs-readout-row">
        {sample === undefined ? null : <PinControl id={sample.id} />}
        {onAsk === undefined ? null : (
          <button type="button" onClick={() => onAsk(witness)}>
            {copy.machines.ask(name)}
          </button>
        )}
      </div>
      {isTrend(code) ? (
        <div>
          <button
            type="button"
            aria-expanded={trendOpen}
            onClick={() => setTrendOpen((o) => !o)}
          >
            {copy.machines.last8h}
          </button>
          {trendOpen ? <TrendChart code={code} index={index} /> : null}
        </div>
      ) : null}
    </article>
  );
});
