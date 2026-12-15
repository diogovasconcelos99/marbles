// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmNewGame } from './ConfirmNewGame';

afterEach(cleanup);

const setup = () => {
  const callbacks = { onConfirm: vi.fn(), onCancel: vi.fn() };
  render(<ConfirmNewGame driverName="Ana" year={2028} racesRun={5} rounds={23} {...callbacks} />);
  return callbacks;
};

describe('ConfirmNewGame', () => {
  it('describes the career that would be replaced', () => {
    setup();

    expect(
      screen.queryByText(/Your career as Ana is in progress \(2028 season, 5 of 23 races run\)/),
    ).not.toBeNull();
  });

  it.each([
    ['Start new game', 'onConfirm'],
    ['Cancel', 'onCancel'],
  ] as const)('%s calls %s and nothing else', (button, expected) => {
    const callbacks = setup();

    fireEvent.click(screen.getByRole('button', { name: button }));

    for (const [name, callback] of Object.entries(callbacks)) {
      expect(callback).toHaveBeenCalledTimes(name === expected ? 1 : 0);
    }
  });
});
