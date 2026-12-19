import { useState } from 'react';
import type { Strategy, TyreCompound } from '../../../engine';
import { DriverLink } from '../../shared/components/DriverLink';
import { Screen } from '../../shared/components/Screen';
import { Table } from '../../shared/components/Table';
import table from '../../shared/components/Table.module.css';
import { TeamLink } from '../../shared/components/TeamLink';
import {
  NO_QUALIFYING_TIME_MARK,
  NO_QUALIFYING_TIME_TITLE,
  ordinal,
  secondsBehind,
} from '../../shared/format';
import {
  COMPOUND_NAMES,
  MOST_PLANNED_STOPS,
  withStartingCompound,
  withStopAdded,
  withStopChanged,
  withStopRemoved,
  type PlanCheck,
  type RaceStrategyView,
} from './raceStrategyView';

interface RaceStrategyProps {
  readonly view: RaceStrategyView;
  /** The problems of a plan for this race, else its time behind the fastest option. */
  readonly checkPlan: (plan: Strategy) => PlanCheck;
  /** Buttons that change the game are disabled while true. */
  readonly busy?: boolean;
  /** Runs the race with the player's car on this plan. */
  readonly onStart: (plan: Strategy) => void;
  /** Leaves without racing: the race stays next, on the same grid. */
  readonly onBack: () => void;
  readonly onDriver: (driverId: string) => void;
  readonly onTeam: (teamId: string) => void;
}

const COMPOUNDS = Object.keys(COMPOUND_NAMES) as TyreCompound[];

/**
 * The next race after qualifying: the grid, and the player's plan for it, starting from the team's
 * plan. The player can load any option, or edit the starting compound and each stop, and starts
 * the race once the plan keeps to the pit rules. The plan is not kept on leaving.
 */
export function RaceStrategy({
  view,
  checkPlan,
  busy = false,
  onStart,
  onBack,
  onDriver,
  onTeam,
}: RaceStrategyProps) {
  const [plan, setPlan] = useState<Strategy>(view.teamStrategy);
  const { problems, timeBehindFastestInSeconds } = checkPlan(plan);

  return (
    <Screen
      title={`Strategy: ${view.circuitName}`}
      actions={
        <>
          <button type="button" onClick={onBack} disabled={busy}>
            Back
          </button>
          <button
            type="button"
            onClick={() => onStart(plan)}
            disabled={busy || problems.length > 0}
          >
            Start race
          </button>
        </>
      }
    >
      <p>
        {view.year}, round {view.round} of {view.rounds}, {view.country}: {view.laps} laps, a pit
        stop costs {view.pitLossInSeconds} s, tyre stress {view.tyreStress} of 5.
      </p>
      <p>
        {view.driverName} starts {ordinal(view.gridPosition)}. Team plan: {view.teamStrategySummary}
        .
      </p>

      <Table variant="compact">
        <caption>Your plan</caption>
        <tbody>
          <tr>
            <th scope="row">Start</th>
            <td>
              <CompoundSelect
                label="Starting tyre"
                value={plan.startingCompound}
                onChange={(compound) => setPlan(withStartingCompound(plan, compound))}
              />
            </td>
            <td />
            <td />
          </tr>
          {plan.stops.map((stop, index) => {
            const name = `Stop ${index + 1}`;
            return (
              <tr key={index}>
                <th scope="row">{name}</th>
                <td>
                  Pit on lap{' '}
                  <input
                    type="number"
                    aria-label={`${name} lap`}
                    min={1}
                    max={view.laps - 1}
                    value={stop.lap}
                    onChange={(event) =>
                      setPlan(withStopChanged(plan, index, { lap: event.target.valueAsNumber }))
                    }
                  />
                </td>
                <td>
                  <CompoundSelect
                    label={`${name} tyre`}
                    value={stop.compound}
                    onChange={(compound) => setPlan(withStopChanged(plan, index, { compound }))}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    aria-label={`Remove ${name.toLowerCase()}`}
                    onClick={() => setPlan(withStopRemoved(plan, index))}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      <p>
        <button
          type="button"
          onClick={() => setPlan(withStopAdded(plan, view.laps))}
          disabled={plan.stops.length >= MOST_PLANNED_STOPS}
        >
          Add stop
        </button>{' '}
        <button type="button" onClick={() => setPlan(view.teamStrategy)}>
          Reset to team plan
        </button>
      </p>
      {problems.length > 0 ? (
        <ul aria-label="Problems with the plan">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : (
        <p>Behind the fastest plan: {secondsBehind(timeBehindFastestInSeconds)}</p>
      )}

      <Table>
        <caption>Plans</caption>
        <thead>
          <tr>
            <th scope="col" title="Fastest first">
              #
            </th>
            <th scope="col">Plan</th>
            <th scope="col" className={table.number}>
              Stops
            </th>
            <th
              scope="col"
              className={table.number}
              title="Time lost against the fastest plan over the race, on tyres and stops alone"
            >
              Behind
            </th>
            <th scope="col" aria-label="Use" />
          </tr>
        </thead>
        <tbody>
          {view.options.map((option, index) => (
            <tr key={option.summary}>
              <td>{index + 1}</td>
              <td>{option.summary}</td>
              <td className={table.number}>{option.stops}</td>
              <td className={table.number}>{secondsBehind(option.timeBehindFastestInSeconds)}</td>
              <td>
                <button
                  type="button"
                  aria-label={`Use ${option.summary}`}
                  onClick={() => setPlan(option.strategy)}
                >
                  Use
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>

      <Table>
        <caption>Grid</caption>
        <thead>
          <tr>
            <th scope="col">Pos</th>
            <th scope="col">Driver</th>
            <th scope="col">Team</th>
          </tr>
        </thead>
        <tbody>
          {view.grid.map((row) => (
            <tr key={row.driverId} className={row.isPlayer ? table.highlight : undefined}>
              <td>{row.position}</td>
              <td>
                <DriverLink driverId={row.driverId} name={row.driverName} onDriver={onDriver} />
                {row.noQualifyingTime && (
                  <span className={table.marker} title={NO_QUALIFYING_TIME_TITLE}>
                    {NO_QUALIFYING_TIME_MARK}
                  </span>
                )}
              </td>
              <td>
                <TeamLink teamId={row.teamId} name={row.teamName} onTeam={onTeam} />
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Screen>
  );
}

interface CompoundSelectProps {
  readonly label: string;
  readonly value: TyreCompound;
  readonly onChange: (compound: TyreCompound) => void;
}

/* A choice of dry compound. */
function CompoundSelect({ label, value, onChange }: CompoundSelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as TyreCompound)}
    >
      {COMPOUNDS.map((compound) => (
        <option key={compound} value={compound}>
          {COMPOUND_NAMES[compound]}
        </option>
      ))}
    </select>
  );
}
