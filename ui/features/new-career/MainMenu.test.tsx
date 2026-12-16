// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MainMenu } from './MainMenu';

afterEach(cleanup);

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('MainMenu', () => {
  it('reports a new game', () => {
    const onNewGame = vi.fn();
    render(<MainMenu onNewGame={onNewGame} />);

    click('New game');

    expect(onNewGame).toHaveBeenCalledOnce();
  });

  it('offers no Continue without a saved game', () => {
    render(<MainMenu onNewGame={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('reports Continue, and only Continue, when a saved game can be resumed', () => {
    const onNewGame = vi.fn();
    const onContinue = vi.fn();
    render(<MainMenu onNewGame={onNewGame} onContinue={onContinue} />);

    click('Continue');

    expect(onContinue).toHaveBeenCalledOnce();
    expect(onNewGame).not.toHaveBeenCalled();
  });
});
