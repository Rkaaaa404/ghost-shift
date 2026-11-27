import { createElement, useEffect, useRef } from 'react';
import { WITNESSES, WITNESS_NAMES } from '../../engine';
import type { SceneProps } from '../scene-model';

/** A stand-in for the 3D scene module in tests (27.5). */
export interface SceneStub {
  /** Pass as `sceneLoader`; resolves to a module with a `Scene` export. */
  loader: () => Promise<unknown>;
  /**
   * Makes the mounted scene apply its Fallback, in the real scene's order:
   * it reports through `onUnavailable` first, then moves focus to the first
   * `[data-gs-witness]` element, and only when focus was in its own toolbar.
   * Throws when no scene is mounted.
   */
  fail(): void;
  /** The newest props the mounted scene was given, or null. */
  props(): SceneProps | null;
}

/**
 * A scene whose toolbar has the class `gs-scene-witnesses` and seven
 * `data-gs-scene-witness` buttons that call `onSelectWitness`, like the real
 * Witness_List. It can report itself unavailable on demand.
 */
export function createSceneStub(): SceneStub {
  let latest: SceneProps | null = null;
  let toolbar: HTMLElement | null = null;

  function StubScene(props: SceneProps): React.JSX.Element {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
      latest = props;
      toolbar = ref.current;
      return () => {
        latest = null;
        toolbar = null;
      };
    });
    return createElement(
      'div',
      { 'data-testid': 'scene-stub', 'data-clock': props.model.clock },
      createElement(
        'div',
        {
          ref,
          role: 'toolbar',
          'aria-label': 'Scene witnesses',
          className: 'gs-scene-witnesses',
        },
        WITNESSES.map((witness) =>
          createElement(
            'button',
            {
              key: witness,
              type: 'button',
              'data-gs-scene-witness': witness,
              onClick: () => props.onSelectWitness(witness),
            },
            `Scene: ${WITNESS_NAMES[witness]}`,
          ),
        ),
      ),
    );
  }

  return {
    loader: () => Promise.resolve({ Scene: StubScene }),
    fail() {
      if (latest === null) throw new Error('No scene stub is mounted.');
      const inToolbar = toolbar?.contains(document.activeElement) ?? false;
      latest.onUnavailable?.();
      if (inToolbar) {
        document.querySelector<HTMLElement>('[data-gs-witness]')?.focus();
      }
    },
    props: () => latest,
  };
}
