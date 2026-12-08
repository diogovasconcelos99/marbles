// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Calendar } from './Calendar';

afterEach(cleanup);

describe('Calendar', () => {
  it.each([
    ['Next race', 'onNextRace'],
    ['Standings', 'onStandings'],
    ['Main menu', 'onMenu'],
  ] as const)('%s calls %s and nothing else', (button, expected) => {
    const props = { onNextRace: vi.fn(), onStandings: vi.fn(), onMenu: vi.fn() };
    render(<Calendar driverName="Ana" teamName="Alpha" {...props} />);

    fireEvent.click(screen.getByRole('button', { name: button }));

    for (const [name, callback] of Object.entries(props)) {
      expect(callback).toHaveBeenCalledTimes(name === expected ? 1 : 0);
    }
  });
});
