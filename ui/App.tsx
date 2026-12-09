import { useState } from 'react';
import { loadSeedWorld } from '../engine';
import { calendarView } from './calendarView';
import { teamOptions } from './driverOptions';
import type { GameStore } from './gameStore';
import { playerSeat } from './playerSeat';
import { latestRaceResult } from './raceResultView';
import { Calendar } from './screens/Calendar';
import { ChooseDriver } from './screens/ChooseDriver';
import { MainMenu } from './screens/MainMenu';
import { RaceResult } from './screens/RaceResult';
import { Standings } from './screens/Standings';
import { standingsView } from './standingsView';
import { useGameState } from './useGameState';

type ScreenName = 'menu' | 'choose-driver' | 'calendar' | 'race-result' | 'standings';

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
  const game = useGameState(store);
  const [screen, setScreen] = useState<ScreenName>('menu');
  const show = (next: ScreenName) => () => setScreen(next);
  const career = game?.career;

  const choose = (driverId: string) => {
    store.startCareer(driverId);
    setScreen('calendar');
  };
  const nextRace = () => {
    store.nextRace();
    setScreen('race-result');
  };

  switch (screen) {
    case 'menu':
      return <MainMenu onNewGame={show('choose-driver')} />;
    case 'choose-driver':
      return <ChooseDriver teams={teams} onChoose={choose} onBack={show('menu')} />;
    case 'calendar':
      // Only reachable once a driver is chosen; this also narrows the type.
      if (!career) return null;
      return (
        <Calendar
          {...playerSeat(career)}
          rounds={calendarView(career)}
          onNextRace={nextRace}
          onStandings={show('standings')}
          onMenu={show('menu')}
          onNewGame={show('choose-driver')}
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
          onCalendar={show('calendar')}
          onNewGame={show('choose-driver')}
        />
      );
  }
}
