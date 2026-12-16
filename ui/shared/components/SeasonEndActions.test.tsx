// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeasonEndActions } from './SeasonEndActions';

afterEach(cleanup);

const renderActions = (props: Partial<Parameters<typeof SeasonEndActions>[0]> = {}) => {
  const onRetire = vi.fn();
  const onNextSeason = vi.fn();
  render(
    <SeasonEndActions
      driverName="Ana"
      canRetire
      onRetire={onRetire}
      onNextSeason={onNextSeason}
      busy={false}
      {...props}
    />,
  );
  return { onRetire, onNextSeason };
};

describe('SeasonEndActions', () => {
  it('goes on to the next season', () => {
    const { onNextSeason } = renderActions();

    fireEvent.click(screen.getByRole('button', { name: 'Next season' }));

    expect(onNextSeason).toHaveBeenCalledOnce();
  });

  it('offers Retire only when the player may retire, and retires only once confirmed', () => {
    const { onRetire } = renderActions();

    fireEvent.click(screen.getByRole('button', { name: 'Retire' }));
    expect(onRetire).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, retire' }));
    expect(onRetire).toHaveBeenCalledOnce();

    cleanup();
    renderActions({ canRetire: false });
    expect(screen.queryByRole('button', { name: 'Retire' })).toBeNull();
  });

  it('disables both while busy', () => {
    renderActions({ busy: true });

    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Next season' }).disabled).toBe(
      true,
    );
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Retire' }).disabled).toBe(true);
  });
});
