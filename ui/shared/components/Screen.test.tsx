// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Screen } from './Screen';

afterEach(cleanup);

describe('Screen', () => {
  it('moves focus to its heading when it appears', () => {
    render(<Screen title="Calendar" actions={null} />);

    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Calendar' }));
  });

  it('starts at the top of the page', () => {
    document.documentElement.scrollTop = 500;

    render(<Screen title="Calendar" actions={null} />);

    expect(document.documentElement.scrollTop).toBe(0);
  });

  it('keeps focus where it is while the screen updates', () => {
    const { rerender } = render(
      <Screen title="Calendar" actions={<button type="button">Next race</button>} />,
    );
    const button = screen.getByRole('button', { name: 'Next race' });
    button.focus();

    rerender(<Screen title="Calendar" actions={<button type="button">Next race</button>} />);

    expect(document.activeElement).toBe(button);
  });
});
