// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TeamOption } from '../driverOptions';
import { ChooseDriver } from './ChooseDriver';

afterEach(cleanup);

const teams: TeamOption[] = [
  {
    teamId: 'alpha',
    teamName: 'Alpha',
    carRating: 90.4,
    drivers: [
      { driverId: 'ana', driverName: 'Ana', age: 21, racePace: 81.4, qualifyingPace: 83 },
      { driverId: 'bruno', driverName: 'Bruno', age: 34, racePace: 82, qualifyingPace: 80.6 },
    ],
  },
];

const setup = () => {
  const props = { teams, onChoose: vi.fn(), onBack: vi.fn() };
  render(<ChooseDriver {...props} />);
  return props;
};

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('ChooseDriver', () => {
  it("shows the team ratings and each driver's age, race pace and qualifying pace", () => {
    setup();

    expect(screen.queryByText('Car rating 90.4')).not.toBeNull();
    expect(screen.queryByText('Age 21')).not.toBeNull();
    expect(screen.queryByText('Age 34')).not.toBeNull();
    expect(screen.queryByText('Race 81.4')).not.toBeNull();
    expect(screen.queryByText('Race 82.0')).not.toBeNull();
    expect(screen.queryByText('Quali 83.0')).not.toBeNull();
    expect(screen.queryByText('Quali 80.6')).not.toBeNull();
  });

  it('reports the id of the chosen driver', () => {
    const { onChoose, onBack } = setup();

    click('Bruno');

    expect(onChoose).toHaveBeenCalledExactlyOnceWith('bruno');
    expect(onBack).not.toHaveBeenCalled();
  });

  it('reports Back without choosing anyone', () => {
    const { onChoose, onBack } = setup();

    click('Back');

    expect(onBack).toHaveBeenCalledOnce();
    expect(onChoose).not.toHaveBeenCalled();
  });
});
