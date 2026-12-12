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

    expect(screen.getByText('Car rating 90.4')).toBeTruthy();
    expect(screen.getByText('Age 21')).toBeTruthy();
    expect(screen.getByText('Age 34')).toBeTruthy();
    expect(screen.getByText('Race 81.4')).toBeTruthy();
    expect(screen.getByText('Race 82.0')).toBeTruthy();
    expect(screen.getByText('Quali 83.0')).toBeTruthy();
    expect(screen.getByText('Quali 80.6')).toBeTruthy();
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
