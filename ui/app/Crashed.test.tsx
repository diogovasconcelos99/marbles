// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Crashed } from './Crashed';

afterEach(cleanup);

describe('Crashed', () => {
  it('reports reload only when the button is clicked', () => {
    const onReload = vi.fn();
    render(<Crashed onReload={onReload} />);
    expect(onReload).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));

    expect(onReload).toHaveBeenCalledOnce();
  });
});
