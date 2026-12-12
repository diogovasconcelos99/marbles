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
      { driverId: 'ana', driverName: 'Ana', age: 21, racePace: 81.4 },
      { driverId: 'bruno', driverName: 'Bruno', age: 34, racePace: 82 },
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
  it("shows the team ratings and each driver's age and race pace", () => {
    setup();

    expect(screen.getByText('Car rating 90.4')).toBeTruthy();
    expect(screen.getByText('Age 21')).toBeTruthy();
    expect(screen.getByText('Age 34')).toBeTruthy();
    expect(screen.getByText('Race pace 81.4')).toBeTruthy();
    expect(screen.getByText('Race pace 82.0')).toBeTruthy();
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
