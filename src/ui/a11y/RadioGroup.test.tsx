import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { RadioGroup } from './RadioGroup';

type Fruit = 'apple' | 'banana' | 'cherry';

const OPTIONS = [
  { value: 'apple', label: 'Apple', description: 'Red' },
  { value: 'banana', label: 'Banana' },
  { value: 'cherry', label: 'Cherry' },
] as const;

function Harness({
  initial = null,
}: {
  initial?: Fruit | null;
}): React.JSX.Element {
  const [value, setValue] = useState<Fruit | null>(initial);
  return (
    <>
      <button>before</button>
      <RadioGroup
        label="Fruit"
        options={OPTIONS}
        value={value}
        onChange={setValue}
      />
      <button>after</button>
    </>
  );
}

const radio = (name: string): HTMLElement =>
  screen.getByRole('radio', { name });

describe('RadioGroup', () => {
  it('names the group and each radio, with the description as description', () => {
    render(<Harness />);
    expect(
      screen.getByRole('radiogroup', { name: 'Fruit' }),
    ).toBeInTheDocument();
    expect(radio('Apple')).toHaveAccessibleDescription('Red');
  });

  it('renders a description label above the description and links both by aria-describedby (D25)', () => {
    render(
      <RadioGroup
        label="Causes"
        options={[
          {
            value: 'a',
            label: 'Cause A',
            description: 'First this, then that.',
            descriptionLabel: 'Expect',
          },
          { value: 'b', label: 'Cause B' },
        ]}
        value={null}
        onChange={() => undefined}
      />,
    );
    const a = radio('Cause A');
    expect(a).toHaveAccessibleName('Cause A');
    expect(a).toHaveAccessibleDescription('Expect: First this, then that.');
    const describedBy = a.getAttribute('aria-describedby') ?? '';
    const description = document.getElementById(describedBy);
    expect(description?.querySelector('.gs-radio-expect')?.textContent).toBe(
      'Expect:',
    );
    expect(radio('Cause B')).not.toHaveAttribute('aria-describedby');
  });

  it('puts the first radio in the tab order when nothing is selected', () => {
    render(<Harness />);
    expect(radio('Apple')).toHaveAttribute('tabindex', '0');
    expect(radio('Banana')).toHaveAttribute('tabindex', '-1');
  });

  it('puts only the selected radio in the tab order', () => {
    render(<Harness initial="banana" />);
    expect(radio('Banana')).toHaveAttribute('tabindex', '0');
    expect(radio('Apple')).toHaveAttribute('tabindex', '-1');
    expect(radio('Banana')).toHaveAttribute('aria-checked', 'true');
  });

  it('selects on click', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(radio('Cherry'));
    expect(radio('Cherry')).toHaveAttribute('aria-checked', 'true');
  });

  it('moves and selects with the arrow keys, wrapping at both ends', async () => {
    const user = userEvent.setup();
    render(<Harness initial="apple" />);
    radio('Apple').focus();
    await user.keyboard('{ArrowRight}');
    expect(radio('Banana')).toHaveFocus();
    expect(radio('Banana')).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{ArrowDown}');
    expect(radio('Cherry')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(radio('Apple')).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(radio('Cherry')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(radio('Banana')).toHaveFocus();
    expect(radio('Banana')).toHaveAttribute('aria-checked', 'true');
  });

  it('moves to the first and last with Home and End', async () => {
    const user = userEvent.setup();
    render(<Harness initial="banana" />);
    radio('Banana').focus();
    await user.keyboard('{End}');
    expect(radio('Cherry')).toHaveFocus();
    expect(radio('Cherry')).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{Home}');
    expect(radio('Apple')).toHaveFocus();
    expect(radio('Apple')).toHaveAttribute('aria-checked', 'true');
  });

  it('selects the focused radio with Space', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    radio('Apple').focus();
    await user.keyboard(' ');
    expect(radio('Apple')).toHaveAttribute('aria-checked', 'true');
  });

  it('leaves the group with Tab and returns to the selected radio', async () => {
    const user = userEvent.setup();
    render(<Harness initial="banana" />);
    await user.tab();
    expect(screen.getByRole('button', { name: 'before' })).toHaveFocus();
    await user.tab();
    expect(radio('Banana')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'after' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(radio('Banana')).toHaveFocus();
  });
});

describe('RadioGroup tag (gameplay-clarity 7.3)', () => {
  const TAGGED = [
    {
      value: 'apple',
      label: 'Apple',
      description: 'Red',
      tag: "Night shift's claim",
    },
    { value: 'banana', label: 'Banana', description: 'Yellow' },
  ] as const;

  it('shows the tag after the label and keeps the label as the accessible name', () => {
    render(
      <RadioGroup
        label="Fruit"
        options={TAGGED}
        value={null}
        onChange={() => {}}
      />,
    );
    const apple = screen.getByRole('radio', { name: 'Apple' });
    expect(apple.querySelector('.gs-radio-tag')?.textContent).toBe(
      "Night shift's claim",
    );
    expect(apple).toHaveAccessibleName('Apple');
  });

  it('reads the tag first in the description, then the description', () => {
    render(
      <RadioGroup
        label="Fruit"
        options={TAGGED}
        value={null}
        onChange={() => {}}
      />,
    );
    expect(
      screen.getByRole('radio', { name: 'Apple' }),
    ).toHaveAccessibleDescription("Night shift's claim. Red");
  });

  it('leaves an option without a tag with no tag element', () => {
    render(
      <RadioGroup
        label="Fruit"
        options={TAGGED}
        value={null}
        onChange={() => {}}
      />,
    );
    const banana = screen.getByRole('radio', { name: 'Banana' });
    expect(banana.querySelector('.gs-radio-tag')).toBeNull();
    expect(banana).toHaveAccessibleDescription('Yellow');
  });
});
