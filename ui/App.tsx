import { useState } from 'react';
import { createGameState, loadSeedWorld, SEED_YEAR, startCareer, type GameState } from '../engine';
import { teamOptions } from './driverOptions';
import { playerSeat } from './playerSeat';
import { randomSeed } from './randomSeed';
import { Calendar } from './screens/Calendar';
import { ChooseDriver } from './screens/ChooseDriver';
import { MainMenu } from './screens/MainMenu';
import { RaceResult } from './screens/RaceResult';
import { Standings } from './screens/Standings';

type ScreenName = 'menu' | 'choose-driver' | 'calendar' | 'race-result' | 'standings';

const seedWorld = loadSeedWorld();
const teams = teamOptions(seedWorld);

/**
 * Switches between screens. Screens receive callbacks and never navigate on their own. There is
 * no router: the game has no pages worth linking to.
 */
export function App() {
  const [screen, setScreen] = useState<ScreenName>('menu');
  // Held here until the store arrives. Nothing is saved yet, so a reload starts over.
  const [game, setGame] = useState<GameState | null>(null);
  const show = (next: ScreenName) => () => setScreen(next);

  const choose = (driverId: string) => {
    setGame(startCareer(seedWorld, createGameState(randomSeed()), driverId, SEED_YEAR));
    setScreen('calendar');
  };

  switch (screen) {
    case 'menu':
      return <MainMenu onNewGame={show('choose-driver')} />;
    case 'choose-driver':
      return <ChooseDriver teams={teams} onChoose={choose} onBack={show('menu')} />;
    case 'calendar':
      // Only reachable once a driver is chosen; this also narrows the type.
      if (!game?.career) return null;
      return (
        <Calendar
          {...playerSeat(game.career)}
          onNextRace={show('race-result')}
          onStandings={show('standings')}
          onMenu={show('menu')}
        />
      );
    case 'race-result':
      return <RaceResult onCalendar={show('calendar')} onStandings={show('standings')} />;
    case 'standings':
      return <Standings onCalendar={show('calendar')} />;
  }
}
