import { useState } from 'react';
import { loadSeedWorld } from '../engine';
import { calendarView } from './calendarView';
import { SaveWarning } from './components/SaveWarning';
import { teamOptions } from './driverOptions';
import type { GameStore } from './gameStore';
import { playerSeat } from './playerSeat';
import { latestRaceResult } from './raceResultView';
import { BrokenSave } from './screens/BrokenSave';
import { Calendar } from './screens/Calendar';
import { ChooseDriver } from './screens/ChooseDriver';
import { ConfirmNewGame } from './screens/ConfirmNewGame';
import { Loading } from './screens/Loading';
import { MainMenu } from './screens/MainMenu';
import { RaceResult } from './screens/RaceResult';
import { Standings } from './screens/Standings';
import { standingsView } from './standingsView';
import { useStoreState } from './useStoreState';

type ScreenName =
  'menu' | 'confirm-new-game' | 'choose-driver' | 'calendar' | 'race-result' | 'standings';

// The grid offered on Choose driver. An existing career uses its own copy of the world instead.
const teams = teamOptions(loadSeedWorld());

interface AppProps {
  readonly store: GameStore;
}

/**
 * Renders the store's state and sends player actions to it. Which screen is open is the only
 * state kept here. Screens receive data and callbacks, and never navigate on their own.
 */
export function App({ store }: AppProps) {
  const state = useStoreState(store);
  const [screen, setScreen] = useState<ScreenName>('menu');

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'broken') {
    return <BrokenSave reason={state.reason} onDelete={() => void store.deleteSave()} />;
  }

  return (
    <>
      {state.saveFailed && <SaveWarning />}
      {renderScreen()}
    </>
  );

  function renderScreen() {
    if (state.status !== 'ready') return null;
    const { game, saving } = state;
    const career = game?.career;
    const show = (next: ScreenName) => () => setScreen(next);

    const choose = (driverId: string) => {
      void store.startCareer(driverId);
      setScreen('calendar');
    };
    const nextRace = () => {
      void store.nextRace();
      setScreen('race-result');
    };
    const simToSeasonEnd = () => {
      void store.simToSeasonEnd();
      setScreen('standings');
    };
    const nextSeason = () => {
      void store.nextSeason();
      setScreen('calendar');
    };

    switch (screen) {
      case 'menu':
        return (
          <MainMenu
            onNewGame={show(career ? 'confirm-new-game' : 'choose-driver')}
            onContinue={career ? show('calendar') : undefined}
          />
        );
      case 'confirm-new-game':
        if (!career) return null;
        return (
          <ConfirmNewGame
            driverName={playerSeat(career).driverName}
            year={career.season.year}
            racesRun={career.season.results.length}
            rounds={career.season.calendar.length}
            onConfirm={show('choose-driver')}
            onCancel={show('menu')}
          />
        );
      case 'choose-driver':
        return <ChooseDriver teams={teams} onChoose={choose} onBack={show('menu')} />;
      case 'calendar':
        // Only reachable once a driver is chosen; this also narrows the type.
        if (!career) return null;
        return (
          <Calendar
            year={career.season.year}
            {...playerSeat(career)}
            rounds={calendarView(career)}
            busy={saving}
            onNextRace={nextRace}
            onSimToSeasonEnd={simToSeasonEnd}
            onStandings={show('standings')}
            onMenu={show('menu')}
            onNextSeason={nextSeason}
          />
        );
      case 'race-result': {
        const race = career && latestRaceResult(career);
        if (!race) return null;
        return (
          <RaceResult race={race} onCalendar={show('calendar')} onStandings={show('standings')} />
        );
      }
      case 'standings':
        if (!career) return null;
        return (
          <Standings
            standings={standingsView(career)}
            busy={saving}
            onCalendar={show('calendar')}
            onNextSeason={nextSeason}
          />
        );
    }
  }
}
