// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Strategy } from '../../../engine';
import { RaceStrategy } from './RaceStrategy';
import type { PlanCheck, RaceStrategyView } from './raceStrategyView';

afterEach(cleanup);

const teamPlan: Strategy = { startingCompound: 'soft', stops: [{ lap: 30, compound: 'medium' }] };
const twoStops: Strategy = {
  startingCompound: 'medium',
  stops: [
    { lap: 20, compound: 'hard' },
    { lap: 45, compound: 'hard' },
  ],
};

const view: RaceStrategyView = {
  year: 2027,
  round: 3,
  rounds: 3,
  circuitName: 'East Bay',
  country: 'Estland',
  laps: 70,
  pitLossInSeconds: 18,
  tyreStress: 1,
  driverName: 'Bea',
  gridPosition: 2,
  grid: [
    {
      position: 1,
      driverId: 'carl',
      driverName: 'Carl',
      teamId: 'beta',
      teamName: 'Beta',
      isPlayer: false,
      noQualifyingTime: false,
    },
    {
      position: 2,
      driverId: 'bea',
      driverName: 'Bea',
      teamId: 'alpha',
      teamName: 'Alpha',
      isPlayer: true,
      noQualifyingTime: false,
    },
  ],
  teamStrategy: teamPlan,
  teamStrategySummary: 'Soft, then Medium from lap 31',
  options: [
    {
      strategy: teamPlan,
      summary: 'Soft, then Medium from lap 31',
      stops: 1,
      timeBehindFastestInSeconds: 0,
    },
    {
      strategy: twoStops,
      summary: 'Medium, then Hard from lap 21, then Hard from lap 46',
      stops: 2,
      timeBehindFastestInSeconds: 4.5,
    },
  ],
};

const fine: PlanCheck = { problems: [], timeBehindFastestInSeconds: 1.25 };

const renderScreen = (
  checkPlan = vi.fn<(plan: Strategy) => PlanCheck>(() => fine),
  busy = false,
) => {
  const handlers = { onStart: vi.fn(), onBack: vi.fn(), onDriver: vi.fn(), onTeam: vi.fn() };
  render(<RaceStrategy view={view} checkPlan={checkPlan} busy={busy} {...handlers} />);
  return { ...handlers, checkPlan };
};
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const startedWith = (onStart: ReturnType<typeof vi.fn>) => onStart.mock.calls[0]?.[0];

describe('RaceStrategy', () => {
  it("starts the race on the team's plan when the player changes nothing", () => {
    const { onStart, checkPlan } = renderScreen();

    expect(screen.getByText('Behind the fastest plan: +1.3 s')).not.toBeNull();
    fireEvent.click(button('Start race'));

    expect(checkPlan).toHaveBeenLastCalledWith(teamPlan);
    expect(startedWith(onStart)).toEqual(teamPlan);
  });

  it('starts the race on the plan as edited: starting tyre, stop lap and stop tyre', () => {
    const { onStart } = renderScreen();

    fireEvent.change(screen.getByLabelText('Starting tyre'), { target: { value: 'medium' } });
    fireEvent.change(screen.getByLabelText('Stop 1 lap'), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText('Stop 1 tyre'), { target: { value: 'hard' } });
    fireEvent.click(button('Start race'));

    expect(startedWith(onStart)).toEqual({
      startingCompound: 'medium',
      stops: [{ lap: 25, compound: 'hard' }],
    });
  });

  it('loads an option into the plan, and resets to the team plan', () => {
    const { onStart } = renderScreen();

    fireEvent.click(button(`Use ${view.options[1]?.summary ?? ''}`));
    expect(screen.getByLabelText<HTMLInputElement>('Stop 2 lap').value).toBe('45');
    fireEvent.click(button('Reset to team plan'));
    fireEvent.click(button('Start race'));

    expect(startedWith(onStart)).toEqual(teamPlan);
  });

  it('adds and removes stops, up to three', () => {
    const { onStart } = renderScreen();

    fireEvent.click(button('Add stop'));
    fireEvent.click(button('Add stop'));
    expect(button('Add stop').disabled).toBe(true);
    fireEvent.click(button('Remove stop 1'));
    fireEvent.click(button('Start race'));

    expect(startedWith(onStart)?.stops).toHaveLength(2);
  });

  it('lists the problems of a plan and will not start the race on it', () => {
    const problem = 'It uses 1 dry compound(s), fewer than the 2 the pit rules require';
    renderScreen(vi.fn(() => ({ problems: [problem], timeBehindFastestInSeconds: null })));

    expect(screen.getByRole('list', { name: 'Problems with the plan' }).textContent).toBe(problem);
    expect(button('Start race').disabled).toBe(true);
  });

  it('will not start or leave while the game is busy, and goes back on Back', () => {
    const busy = renderScreen(undefined, true);
    expect(button('Start race').disabled).toBe(true);
    expect(button('Back').disabled).toBe(true);
    cleanup();

    const { onBack } = renderScreen();
    fireEvent.click(button('Back'));
    expect(onBack).toHaveBeenCalledOnce();
    expect(busy.onStart).not.toHaveBeenCalled();
  });
});
