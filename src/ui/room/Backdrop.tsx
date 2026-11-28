import { memo, useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { WITNESS_NAMES } from '../../engine';
import type { Witness } from '../../sim';
import { copy } from '../copy';
import { useGuideTarget } from '../onboarding/GuideContext';
import type { SceneViewModel } from '../scene-model';
import {
  BACKDROP_HEIGHT,
  BACKDROP_WIDTH,
  BEACON,
  DIM_PATH,
  HOTSPOTS,
  PART_RECTS,
} from './backdrop-layout';

const VIEW_BOX = `0 0 ${BACKDROP_WIDTH} ${BACKDROP_HEIGHT}`;

/** x positions of the belt rollers, evenly along the belt. */
const ROLLERS = [76, 116, 156, 196, 236, 276, 316, 356] as const;

/**
 * The static drawing of the shed (4.3): SVG rectangles, polygons, lines and
 * circles in a 640 × 360 box. It takes no props, holds no text and has no
 * animation, so it never re-renders (25.4) and shows nothing of the case.
 */
export const BackdropDrawing = memo(
  function BackdropDrawing(): React.JSX.Element {
    const belt = PART_RECTS.belt;
    const motor = PART_RECTS.stator;
    const bearing = PART_RECTS.bearing;
    const drive = PART_RECTS.drive;
    const plc = PART_RECTS.logbook;
    const note = PART_RECTS['day-shift'];
    const clipboard = PART_RECTS['night-watch'];
    return (
      <svg
        className="gs-backdrop-svg"
        viewBox={VIEW_BOX}
        aria-hidden="true"
        focusable="false"
      >
        <rect
          className="gs-shed-floor"
          x="0"
          y="250"
          width="640"
          height="110"
        />
        <rect className="gs-shed-wall" x="0" y="0" width="640" height="250" />
        {[80, 160, 240, 320, 400, 480].map((x) => (
          <line
            key={x}
            className="gs-shed-edge"
            x1={x}
            y1="0"
            x2={x}
            y2="250"
          />
        ))}
        <line className="gs-shed-edge" x1="0" y1="250" x2="640" y2="250" />
        <polygon
          className="gs-shed-edge-fill"
          points="0,300 640,300 640,312 0,312"
        />

        {/* The belt and its rollers. */}
        <rect
          className="gs-shed-machine"
          x={belt.x}
          y={belt.y}
          width={belt.width}
          height={belt.height}
        />
        <line
          className="gs-shed-edge"
          x1={belt.x}
          y1={belt.y + 8}
          x2={belt.x + belt.width}
          y2={belt.y + 8}
        />
        {ROLLERS.map((x) => (
          <circle
            key={x}
            className="gs-shed-edge-fill"
            cx={x}
            cy={belt.y + belt.height - 8}
            r="5"
          />
        ))}
        <polygon
          className="gs-shed-edge-fill"
          points="70,260 80,260 80,300 70,300"
        />
        <polygon
          className="gs-shed-edge-fill"
          points="360,260 370,260 370,300 360,300"
        />

        {/* The bearing housing, the motor and the drive cabinet. */}
        <rect
          className="gs-shed-machine"
          x={bearing.x}
          y={bearing.y}
          width={bearing.width}
          height={bearing.height}
        />
        <circle
          className="gs-shed-edge-fill"
          cx={bearing.x + bearing.width / 2}
          cy={bearing.y + bearing.height / 2}
          r="6"
        />
        <rect
          className="gs-shed-machine"
          x={motor.x}
          y={motor.y}
          width={motor.width}
          height={motor.height}
        />
        {[0, 1, 2, 3].map((i) => (
          <line
            key={i}
            className="gs-shed-edge"
            x1={motor.x + 6}
            y1={motor.y + 10 + i * 12}
            x2={motor.x + motor.width - 6}
            y2={motor.y + 10 + i * 12}
          />
        ))}
        <rect
          className="gs-shed-machine"
          x={drive.x}
          y={drive.y}
          width={drive.width}
          height={drive.height}
        />
        <line
          className="gs-shed-edge"
          x1={drive.x + drive.width / 2}
          y1={drive.y}
          x2={drive.x + drive.width / 2}
          y2={drive.y + drive.height}
        />
        <circle
          className="gs-shed-edge-fill"
          cx={drive.x + 10}
          cy={drive.y + 16}
          r="4"
        />
        <circle
          className="gs-shed-edge-fill"
          cx={drive.x + drive.width - 10}
          cy={drive.y + 16}
          r="4"
        />

        {/* The control booth: body, window, pillar, PLC cabinet, desk, note and clipboard. */}
        <rect
          className="gs-shed-booth"
          x="520"
          y="110"
          width="110"
          height="170"
        />
        <rect
          className="gs-shed-window"
          x="560"
          y="125"
          width="62"
          height="42"
        />
        <line className="gs-shed-edge" x1="591" y1="125" x2="591" y2="167" />
        <polygon
          className="gs-shed-edge-fill"
          points="520,110 524,110 524,280 520,280"
        />
        <rect
          className="gs-shed-plc"
          x={plc.x}
          y={plc.y}
          width={plc.width}
          height={plc.height}
        />
        <line
          className="gs-shed-edge"
          x1={plc.x + 6}
          y1={plc.y + 20}
          x2={plc.x + plc.width - 6}
          y2={plc.y + 20}
        />
        <circle
          className="gs-shed-edge-fill"
          cx={plc.x + 10}
          cy={plc.y + 10}
          r="3"
        />
        <rect
          className="gs-shed-machine"
          x="592"
          y="237"
          width="38"
          height="10"
        />
        <polygon
          className="gs-shed-edge-fill"
          points="598,247 604,247 604,280 598,280"
        />
        <rect
          className="gs-shed-paper"
          x={note.x}
          y={note.y}
          width={note.width}
          height={note.height}
        />
        <line
          className="gs-shed-edge"
          x1={note.x + 4}
          y1={note.y + 8}
          x2={note.x + note.width - 4}
          y2={note.y + 8}
        />
        <rect
          className="gs-shed-paper"
          x={clipboard.x}
          y={clipboard.y}
          width={clipboard.width}
          height={clipboard.height}
        />
        <line
          className="gs-shed-edge"
          x1={clipboard.x + 5}
          y1={clipboard.y + 10}
          x2={clipboard.x + clipboard.width - 5}
          y2={clipboard.y + 10}
        />
      </svg>
    );
  },
);

interface BackdropLightsProps {
  lightsOn: boolean;
  beaconOn: boolean;
}

/**
 * The two lamps of the case (Should 29.2), drawn over `BackdropDrawing` in the
 * same 640 × 360 box: a shade around the seven parts while `lightsOn` is
 * false, and a lit beacon on the booth roof while `beaconOn` is true. Both are
 * static classes of the two booleans, with no animation or transition (23.1),
 * so reduced motion changes nothing here.
 */
export const BackdropLights = memo(function BackdropLights({
  lightsOn,
  beaconOn,
}: BackdropLightsProps): React.JSX.Element {
  return (
    <svg
      className="gs-backdrop-svg gs-backdrop-lights"
      viewBox={VIEW_BOX}
      aria-hidden="true"
      focusable="false"
      data-lights={lightsOn ? 'on' : 'off'}
      data-beacon={beaconOn ? 'on' : 'off'}
    >
      {lightsOn ? null : (
        <path className="gs-shed-dim" fillRule="evenodd" d={DIM_PATH} />
      )}
      <rect
        className="gs-shed-edge-fill"
        x={BEACON.base.x}
        y={BEACON.base.y}
        width={BEACON.base.width}
        height={BEACON.base.height}
      />
      <circle
        className={beaconOn ? 'gs-shed-lamp-lit' : 'gs-shed-lamp'}
        cx={BEACON.cx}
        cy={BEACON.cy}
        r={BEACON.r}
      />
      {beaconOn
        ? BEACON.rays.map(([x1, y1, x2, y2]) => (
            <line
              key={`${x1}-${y1}`}
              className="gs-shed-ray"
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
            />
          ))
        : null}
    </svg>
  );
});

interface BackdropProps {
  /** `selectedWitness` (4.7), the two lamps the Cursor sets (Should 29.2), and the witnesses checked at the Cursor (Witness_Markers). */
  model: Pick<SceneViewModel, 'selectedWitness' | 'lightsOn' | 'beaconOn'> & {
    checked?: readonly Witness[];
    tabStopWitness?: Witness;
  };
  onSelectWitness: (witness: Witness) => void;
  /** False for the loading placeholder: the drawing alone, hidden from assistive technology (4.2). */
  showHotspots?: boolean;
}

/**
 * The 2D Backdrop (Requirement 4): the drawing in a centred 16:9 box with one
 * HTML button over each part. The Hotspots are one tab stop; the arrows, Home
 * and End move between them and Enter or Space activate (4.5). The only state
 * shown is `aria-pressed` on the selected witness (4.7).
 */
export function Backdrop({
  model,
  onSelectWitness,
  showHotspots = true,
}: BackdropProps): React.JSX.Element {
  const [roving, setRoving] = useState<Witness | null>(null);
  const descriptionBase = useId();
  const groupGuide = useGuideTarget('room-witness');
  const first = HOTSPOTS[0]?.witness;
  const stop = roving ?? model.selectedWitness ?? model.tabStopWitness ?? first;
  const checked = new Set<Witness>(model.checked ?? []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const keys = [
      'ArrowRight',
      'ArrowDown',
      'ArrowLeft',
      'ArrowUp',
      'Home',
      'End',
    ];
    if (!keys.includes(event.key)) return;
    const buttons = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
        'button[data-gs-witness]',
      ),
    ];
    const at = buttons.findIndex((b) => b === document.activeElement);
    if (at < 0 || buttons.length === 0) return;
    event.preventDefault();
    const last = buttons.length - 1;
    let next: number;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = at === last ? 0 : at + 1;
    } else next = at === 0 ? last : at - 1;
    buttons[next]?.focus();
  };

  return (
    <div className="gs-backdrop" aria-hidden={showHotspots ? undefined : true}>
      <div className="gs-backdrop-box">
        <BackdropDrawing />
        <BackdropLights lightsOn={model.lightsOn} beaconOn={model.beaconOn} />
        {showHotspots ? (
          <div
            role="group"
            aria-label={copy.room.witnessGroup}
            className="gs-hotspots"
            {...groupGuide}
            onKeyDown={onKeyDown}
          >
            {HOTSPOTS.map((h) => {
              const name = WITNESS_NAMES[h.witness];
              const accessibleName = copy.room.hotspotName(name, h.part);
              const isChecked = checked.has(h.witness);
              return (
                <button
                  key={h.witness}
                  type="button"
                  className="gs-hotspot"
                  data-gs-witness={h.witness}
                  data-checked={isChecked ? 'true' : 'false'}
                  aria-label={accessibleName}
                  aria-describedby={`${descriptionBase}-${h.witness}`}
                  aria-pressed={
                    model.selectedWitness === h.witness ? true : undefined
                  }
                  tabIndex={stop === h.witness ? 0 : -1}
                  style={{
                    left: `${h.left}%`,
                    top: `${h.top}%`,
                    width: `${h.width}%`,
                    height: `${h.height}%`,
                  }}
                  onFocus={() => setRoving(h.witness)}
                  onClick={() => onSelectWitness(h.witness)}
                >
                  <span aria-hidden="true" className="gs-marker-glyph">
                    {isChecked ? '✓' : '◇'}
                  </span>
                  <span className="gs-hotspot-tag">{name}</span>
                </button>
              );
            })}
            {HOTSPOTS.map((h) => (
              <span
                key={h.witness}
                id={`${descriptionBase}-${h.witness}`}
                className="gs-visually-hidden"
              >
                {checked.has(h.witness)
                  ? copy.marker.asked
                  : copy.marker.notAsked}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
