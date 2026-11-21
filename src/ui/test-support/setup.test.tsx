import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

describe('ui test project', () => {
  it('runs in jsdom with jest-dom matchers', () => {
    render(<button>Open the case file</button>);
    expect(screen.getByRole('button')).toHaveAccessibleName(
      'Open the case file',
    );
  });
});
