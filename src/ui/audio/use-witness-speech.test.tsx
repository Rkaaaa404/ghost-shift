import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Narration } from '../../engine';
import { ShellContext, type ShellSettings } from '../components/ShellControls';
import { useWitnessSpeech, type WitnessSpeech } from './use-witness-speech';
import type { SpeechDeps, SpeechLike, UtteranceLike } from './witness-speech';

function settings(soundOn: boolean): ShellSettings {
  return {
    soundAvailable: true,
    soundOn,
    toggleSound: () => undefined,
    reduceEffects: false,
    toggleReduceEffects: () => undefined,
    view3d: false,
    toggleView3d: () => undefined,
    replayColdOpen: () => undefined,
    cue: () => undefined,
    tape: () => undefined,
  };
}

function fakeDeps() {
  const spoken: UtteranceLike[] = [];
  const cancel = vi.fn();
  const synth: SpeechLike = { speak: (u) => spoken.push(u), cancel };
  const deps: SpeechDeps = {
    synth,
    makeUtterance: (text) => ({ text, pitch: 1, rate: 1, volume: 1, lang: 'en-US' }),
  };
  return { deps, spoken, cancel };
}

function reply(text: string): Narration {
  return {
    kind: 'testimony',
    witness: 'belt',
    cursor: 400,
    claims: [{ text, evidence_ids: [] }] as never,
    unsupported: false,
    source: 'template',
  };
}

interface HostProps {
  soundOn: boolean;
  cursor: number;
  pending: unknown;
  deps: SpeechDeps;
}

/** Renders the hook inside the shell context and keeps its latest return value. */
function setup(initial: HostProps) {
  const holder: { current: WitnessSpeech | null } = { current: null };
  function Speaker(props: Omit<HostProps, 'soundOn'>) {
    holder.current = useWitnessSpeech(props);
    return null;
  }
  function Host(props: HostProps) {
    return (
      <ShellContext.Provider value={settings(props.soundOn)}>
        <Speaker cursor={props.cursor} pending={props.pending} deps={props.deps} />
      </ShellContext.Provider>
    );
  }
  const view = render(<Host {...initial} />);
  const speech = () => {
    if (holder.current === null) throw new Error('hook not rendered');
    return holder.current;
  };
  return { view, Host, speech };
}

describe('useWitnessSpeech', () => {
  it('speaks when sound is on', () => {
    const { deps, spoken } = fakeDeps();
    const { speech } = setup({ soundOn: true, cursor: 400, pending: null, deps });
    speech().speak('belt', reply('It was steady.'), 400);
    expect(spoken.map((u) => u.text)).toEqual(['It was steady.']);
  });

  it('is silent when sound is off', () => {
    const { deps, spoken } = fakeDeps();
    const { speech } = setup({ soundOn: false, cursor: 400, pending: null, deps });
    speech().speak('belt', reply('It was steady.'), 400);
    expect(spoken).toHaveLength(0);
  });

  it('cancels the speech when sound is muted', () => {
    const { deps, spoken, cancel } = fakeDeps();
    const { view, Host } = setup({ soundOn: true, cursor: 400, pending: null, deps });
    // Speech starts; muting must cancel it.
    const before = cancel.mock.calls.length;
    view.rerender(<Host soundOn={false} cursor={400} pending={null} deps={deps} />);
    expect(cancel.mock.calls.length).toBeGreaterThan(before);
    expect(spoken).toHaveLength(0);
  });

  it('cancels the speech when a question becomes pending', () => {
    const { deps, cancel } = fakeDeps();
    const { speech, view, Host } = setup({ soundOn: true, cursor: 400, pending: null, deps });
    speech().speak('belt', reply('It was steady.'), 400);
    const before = cancel.mock.calls.length;
    view.rerender(
      <Host soundOn cursor={400} pending={{ seq: 2 }} deps={deps} />,
    );
    expect(cancel.mock.calls.length).toBeGreaterThan(before);
  });

  it('cancels the speech on unmount', () => {
    const { deps, cancel } = fakeDeps();
    const { speech, view } = setup({ soundOn: true, cursor: 400, pending: null, deps });
    speech().speak('belt', reply('It was steady.'), 400);
    const before = cancel.mock.calls.length;
    view.unmount();
    expect(cancel.mock.calls.length).toBeGreaterThan(before);
  });

  it('cancels the speech when the Cursor moves before the spoken reply', () => {
    const { deps, cancel } = fakeDeps();
    const { speech, view, Host } = setup({ soundOn: true, cursor: 400, pending: null, deps });
    speech().speak('belt', reply('It was steady.'), 400);
    const before = cancel.mock.calls.length;
    view.rerender(<Host soundOn cursor={399} pending={null} deps={deps} />);
    expect(cancel.mock.calls.length).toBeGreaterThan(before);
  });

  it('does not speak a reply asked later than the Cursor', () => {
    const { deps, spoken } = fakeDeps();
    const { speech } = setup({ soundOn: true, cursor: 300, pending: null, deps });
    speech().speak('belt', reply('It was steady.'), 400);
    expect(spoken).toHaveLength(0);
  });
});
