import { useId, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { VisuallyHidden } from './VisuallyHidden';

export interface RadioOption<T extends string> {
  value: T;
  label: string;
  /** Secondary text, exposed as the accessible description. */
  description?: string;
  /** A short label shown above the description and read with it (D25). */
  descriptionLabel?: string;
  /**
   * A status shown after the label (gameplay-clarity 7.3). It is read first in the
   * description, and it is not part of the accessible name.
   */
  tag?: string;
  /** Extra data-* attributes for the button, for example to find it from outside. */
  data?: Readonly<Record<`data-${string}`, string>>;
}

interface RadioGroupProps<T extends string> {
  /** Accessible name of the group. */
  label: string;
  options: readonly RadioOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
}

/**
 * A single-selection group with a roving tabindex. Arrow keys, Home and End
 * move the selection and the focus together; Tab leaves the group (U8).
 */
export function RadioGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: RadioGroupProps<T>): React.JSX.Element {
  const baseId = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = options.findIndex((o) => o.value === value);
  const tabbable = selected >= 0 ? selected : 0;

  function move(to: number): void {
    const target = options[(to + options.length) % options.length];
    if (target === undefined) return;
    const index = options.indexOf(target);
    buttons.current[index]?.focus();
    onChange(target.value);
  }

  function onKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ): void {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        move(index + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        move(index - 1);
        break;
      case 'Home':
        move(0);
        break;
      case 'End':
        move(options.length - 1);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return (
    <div role="radiogroup" aria-label={label} className="gs-radiogroup">
      {options.map((option, index) => {
        const descriptionId = `${baseId}-d${index}`;
        const labelId = `${baseId}-l${index}`;
        const checked = index === selected;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-labelledby={labelId}
            aria-describedby={
              option.description === undefined ? undefined : descriptionId
            }
            tabIndex={index === tabbable ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
            {...option.data}
          >
            <span id={labelId}>{option.label}</span>
            {option.tag === undefined ? null : (
              <>
                {' '}
                <span className="gs-radio-tag">{option.tag}</span>
              </>
            )}
            {option.description === undefined ? null : (
              <span
                id={descriptionId}
                className="gs-muted gs-radio-description"
              >
                {/* The space stays outside the label span: a trailing space inside
                    a nested span is dropped from the computed description. */}
                {option.tag === undefined ? null : (
                  <>
                    <VisuallyHidden>{`${option.tag}.`}</VisuallyHidden>{' '}
                  </>
                )}
                {option.descriptionLabel === undefined ? null : (
                  <>
                    <span className="gs-radio-expect">
                      {option.descriptionLabel}:
                    </span>{' '}
                  </>
                )}
                {option.description}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
