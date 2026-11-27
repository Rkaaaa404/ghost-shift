import { memo, useState } from 'react';
import { PinControl } from '../../components/PinControl';
import { copy } from '../../copy';
import type { LedgerIndex } from '../../data/ledger-index';
import { SIGNAL_AXES, bandStatus } from '../../panels/charts/axes';
import type { ChartCode, TrendCode } from '../../panels/charts/axes';
import { SignalChart } from '../../panels/charts/SignalChart';
import { TrendChart } from '../../panels/charts/TrendChart';
import { TermButton } from '../../onboarding/TermButton';
import { plainRange, plainReading } from './plain-format';

/** Glossary terms shown beside the reading title. */
const TITLE_TERMS: Readonly<Record<ChartCode, readonly string[]>> = {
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
 * One charted signal in plain words (Requirement 3.3, part 1): the plain name
 * with its Term_Buttons, the reading at the Cursor with a band shape, the
 * normal range, a sparkline, one Pin for the sample at the Cursor, and the
 * "Last 8 hours" trend for TMP and VIB. The witness name and any Ask button
 * belong to the caller. `titleId` names the heading for the caller's region.
 */
export const SensorReading = memo(function SensorReading({
  code,
  cursor,
  index,
  titleId,
}: {
  code: ChartCode;
  cursor: number;
  index: LedgerIndex;
  titleId: string;
}): React.JSX.Element {
  const readingId = `${titleId}-reading`;
  const [trendOpen, setTrendOpen] = useState(false);
  const sample = index.sampleAt(code, cursor);
  const status =
    sample === undefined
      ? null
      : bandStatus(sample.raw, SIGNAL_AXES[code].band);
  return (
    <>
      <h3 id={titleId} className="gs-machine-title">
        {copy.machines.name[code]}
        {(TITLE_TERMS[code] ?? []).map((term) => (
          <TermButton key={term} term={term} />
        ))}
      </h3>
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
    </>
  );
});
