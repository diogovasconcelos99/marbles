// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RetireButton } from './RetireButton';

afterEach(cleanup);

const setup = (busy = false) => {
  const onRetire = vi.fn();
  render(<RetireButton driverName="Ana" onRetire={onRetire} busy={busy} />);
  return onRetire;
};

describe('RetireButton', () => {
  it('asks to confirm before retiring', () => {
    const onRetire = setup();

    fireEvent.click(screen.getByRole('button', { name: 'Retire' }));

    expect(onRetire).not.toHaveBeenCalled();
    expect(screen.queryByText(/Retire Ana for good\?/)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, retire' }));
    expect(onRetire).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Retire' })).not.toBeNull();
  });

  it('goes back to the plain button on Cancel, without retiring', () => {
    const onRetire = setup();

    fireEvent.click(screen.getByRole('button', { name: 'Retire' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onRetire).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Yes, retire' })).toBeNull();
  });

  it('is disabled while busy', () => {
    setup(true);

    expect(screen.getByRole('button', { name: 'Retire' })).toHaveProperty('disabled', true);
  });
});
