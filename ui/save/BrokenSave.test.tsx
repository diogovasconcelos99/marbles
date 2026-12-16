// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrokenSave } from './BrokenSave';

afterEach(cleanup);

describe('BrokenSave', () => {
  it('shows the reason it is given', () => {
    render(<BrokenSave reason="The saved game is damaged." onDelete={vi.fn()} />);

    expect(screen.queryByText('The saved game is damaged.')).not.toBeNull();
  });

  it('reports delete only when the button is clicked', () => {
    const onDelete = vi.fn();
    render(<BrokenSave reason="Damaged." onDelete={onDelete} />);
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Delete and start over' }));

    expect(onDelete).toHaveBeenCalledOnce();
  });
});
