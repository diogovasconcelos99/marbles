// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

afterEach(cleanup);

/* React and the boundary both report a caught error to the console; keep test output clean. */
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

function Broken(): never {
  throw new Error('Broken screen');
}

describe('ErrorBoundary', () => {
  it('shows its children while they render', () => {
    render(
      <ErrorBoundary fallback={<p>Fallback</p>}>
        <p>Content</p>
      </ErrorBoundary>,
    );

    expect(screen.getByText('Content')).toBeTruthy();
    expect(screen.queryByText('Fallback')).toBeNull();
  });

  it('shows the fallback instead when a child throws while rendering', () => {
    render(
      <ErrorBoundary fallback={<p>Fallback</p>}>
        <Broken />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Fallback')).toBeTruthy();
  });

  it('reports the error to the console', () => {
    render(
      <ErrorBoundary fallback={<p>Fallback</p>}>
        <Broken />
      </ErrorBoundary>,
    );

    expect(console.error).toHaveBeenCalledWith(
      'A screen failed to render',
      expect.objectContaining({ message: 'Broken screen' }),
      expect.any(String),
    );
  });
});
