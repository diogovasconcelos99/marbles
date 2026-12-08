import { useState } from 'react';
import { Calendar } from './screens/Calendar';
import { ChooseDriver } from './screens/ChooseDriver';
import { MainMenu } from './screens/MainMenu';
import { RaceResult } from './screens/RaceResult';
import { Standings } from './screens/Standings';

type ScreenName = 'menu' | 'choose-driver' | 'calendar' | 'race-result' | 'standings';

/**
 * Switches between screens. Screens receive callbacks and never navigate on their own. There is
 * no router: the game has no pages worth linking to.
 */
export function App() {
  const [screen, setScreen] = useState<ScreenName>('menu');
  const show = (next: ScreenName) => () => setScreen(next);

  switch (screen) {
    case 'menu':
      return <MainMenu onNewGame={show('choose-driver')} />;
    case 'choose-driver':
      return <ChooseDriver onConfirm={show('calendar')} onBack={show('menu')} />;
    case 'calendar':
      return (
        <Calendar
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
