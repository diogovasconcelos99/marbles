// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tableRows } from '../../testing/tables';
import { Offers } from './Offers';
import type { OfferRow, OffersView } from './offersView';

afterEach(cleanup);

const row = (overrides: Partial<OfferRow>): OfferRow => ({
  teamId: 'alpha',
  teamName: 'Alpha',
  isCurrentTeam: false,
  carRating: 91.44,
  carRank: 1,
  reliability: 0.9,
  lastPosition: 2,
  teammates: [],
  seasons: 1,
  contractUntil: 2027,
  ...overrides,
});

const view = (rows: readonly OfferRow[], lastChance = false): OffersView => ({
  year: 2027,
  driverName: 'Bea',
  rows,
  lastChance,
});

const offers = view([
  row({ teammates: [{ driverId: 'ana', name: 'Ana', overallPace: 89 }] }),
  row({
    teamId: 'beta',
    teamName: 'Beta',
    isCurrentTeam: true,
    carRating: 80,
    carRank: 3,
    reliability: 0.85,
    lastPosition: 1,
    seasons: 3,
    contractUntil: 2029,
  }),
]);

const renderView = (shown: OffersView, busy = false) => {
  const handlers = {
    onSign: vi.fn(),
    onSitOut: vi.fn(),
    onBack: vi.fn(),
    onDriver: vi.fn(),
    onTeam: vi.fn(),
  };
  render(<Offers view={shown} busy={busy} {...handlers} />);
  return handlers;
};

describe('Offers', () => {
  it('lists every offer in the order given, with the team info and the contract', () => {
    renderView(offers);

    expect(screen.queryByRole('heading', { name: 'Offers for 2027' })).not.toBeNull();
    expect(tableRows('Offers')).toEqual([
      ['Car', 'Team', 'Rating', 'Rel', 'Last season', 'Teammate', 'Contract', ''],
      ['1st', 'Alpha', '91.4', '90%', '2nd', 'Ana89.0', '1 seasonto 2027', 'Sign'],
      [
        '3rd',
        'BetaCurrent team',
        '80.0',
        '85%',
        '1st',
        'Not signed yet',
        '3 seasonsto 2029',
        'Sign',
      ],
    ]);
  });

  it('shows no last position for a team that did not race the finished season', () => {
    renderView(view([row({ lastPosition: null })]));

    expect(tableRows('Offers')[1]?.[4]).toBe('-');
  });

  it('signs the offer picked, or sits the year out', () => {
    const { onSign, onSitOut } = renderView(offers);

    fireEvent.click(screen.getByRole('button', { name: 'Sign for Beta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sit out the year' }));

    expect(onSign).toHaveBeenCalledExactlyOnceWith('beta');
    expect(onSitOut).toHaveBeenCalledOnce();
  });

  it('says so when no team made an offer, and continues as a free agent', () => {
    const { onSitOut } = renderView(view([]));

    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText(/No team has offered Bea a seat for 2027/)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onSitOut).toHaveBeenCalledOnce();
  });

  it('opens teams and teammates, and goes back without deciding', () => {
    const { onTeam, onDriver, onBack, onSign, onSitOut } = renderView(offers);

    fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onTeam).toHaveBeenCalledExactlyOnceWith('alpha');
    expect(onDriver).toHaveBeenCalledExactlyOnceWith('ana');
    expect(onBack).toHaveBeenCalledOnce();
    expect(onSign).not.toHaveBeenCalled();
    expect(onSitOut).not.toHaveBeenCalled();
  });

  it('disables every decision while a save is being written', () => {
    renderView(offers, true);

    for (const name of ['Sign for Alpha', 'Sign for Beta', 'Sit out the year', 'Back']) {
      expect(screen.getByRole('button', { name }).hasAttribute('disabled')).toBe(true);
    }
  });

  describe('in the last winter to find a seat', () => {
    it('warns that sitting out means retiring', () => {
      const { onSitOut } = renderView(view(offers.rows, true));

      expect(screen.queryByText(/on the market for the last time/)).not.toBeNull();
      expect(screen.queryByRole('button', { name: 'Sit out the year' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Sit out and retire' }));
      expect(onSitOut).toHaveBeenCalledOnce();
    });

    it('says the player retires when no team made an offer', () => {
      renderView(view([], true));

      expect(screen.queryByText(/They retire, and the career goes on without them/)).not.toBeNull();
      expect(screen.queryByText(/try again next winter/)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeNull();
    });
  });
});
