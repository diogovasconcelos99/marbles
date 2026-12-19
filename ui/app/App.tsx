import { useReducer } from 'react';
import { careerSeason, careerSeasons, SIT_OUT, type Strategy } from '../../engine';
import { Calendar, calendarView } from '../features/calendar';
import { DriverProfile, driverProfileView } from '../features/driver-profile';
import { FreeAgents, freeAgentsView } from '../features/free-agent';
import { History, historyView, Records, recordsView } from '../features/history';
import type { TeamOption } from '../features/new-career';
import { ChooseDriver, ConfirmNewGame, MainMenu } from '../features/new-career';
import { Offers, offersView, playerMarketOf } from '../features/market-offers';
import { RaceResult, raceResultView } from '../features/race-result';
import {
  checkPlan,
  RaceStrategy,
  raceStrategyView,
  upcomingRaceWeekendOf,
} from '../features/race-strategy';
import { RetiredDrivers, retiredDriversView } from '../features/retired-drivers';
import { Rookies, rookiesView } from '../features/rookies';
import { Standings, standingsView } from '../features/standings';
import { TeamProfile, teamProfileView } from '../features/team-profile';
import { Transfers, transfersView } from '../features/transfers';
import { BrokenSave, SaveWarning } from '../save';
import type { GameStore } from './gameStore';
import { Loading } from './Loading';
import { navigate, START, type ScreenName } from './navigation';
import { playerSeat } from './playerSeat';
import { profileKey, type Profile } from './profileStack';
import { runAction } from './storeAction';
import { useStoreState } from './useStoreState';

/** How many seasons the debug button on the calendar completes. */
const DEBUG_SIM_SEASONS = 10;

// The grid offered on Choose driver. An existing career uses its own copy of the world instead.
interface AppProps {
  readonly store: GameStore;
  /** The grid a new career starts from, offered on Choose driver. */
  readonly teams: readonly TeamOption[];
}

/**
 * Renders the store's state and sends player actions to it. Where the player is in the app is the
 * only state kept here, and its rules live in `navigation.ts`. Screens receive data and callbacks,
 * and never navigate on their own.
 */
export function App({ store, teams }: AppProps) {
  const state = useStoreState(store);
  const [navigation, dispatch] = useReducer(navigate, START);
  const { screen, profiles, viewedYear, raceRound } = navigation;

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'broken') {
    return (
      <BrokenSave
        reason={state.reason}
        onDelete={() => runAction(store, () => store.deleteSave())}
      />
    );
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
    const show = (next: ScreenName) => () => dispatch({ kind: 'show', screen: next });
    const play = (next: ScreenName) => dispatch({ kind: 'play', screen: next });
    const viewedSeason =
      (career && viewedYear !== null && careerSeason(career, viewedYear)) || career?.season;
    const isCurrent = viewedSeason === career?.season;
    const years = career ? careerSeasons(career).map((s) => s.year) : [];
    const currentYear = career?.season.year;
    const pickYear = (year: number) => dispatch({ kind: 'pick-year', year, currentYear });
    const openYearStandings = (year: number) =>
      dispatch({ kind: 'open-year-standings', year, currentYear });
    const open = (profile: Profile) => dispatch({ kind: 'open-profile', profile });
    const openDriver = (id: string) => open({ kind: 'driver', id });
    const openTeam = (id: string) => open({ kind: 'team', id });
    const back = () => dispatch({ kind: 'back' });
    const close = () => dispatch({ kind: 'close-profiles' });

    const top = profiles.at(-1);
    if (career && top?.kind === 'driver') {
      const profile = driverProfileView(career, top.id);
      if (profile)
        return (
          <DriverProfile
            key={profileKey(top)}
            profile={profile}
            onTeam={openTeam}
            onDriver={openDriver}
            onYear={openYearStandings}
            onBack={back}
            onClose={close}
          />
        );
    }
    if (career && top?.kind === 'team') {
      const profile = teamProfileView(career, top.id);
      if (profile)
        return (
          <TeamProfile
            key={profileKey(top)}
            profile={profile}
            onDriver={openDriver}
            onBack={back}
            onClose={close}
          />
        );
    }

    const choose = (driverId: string) => {
      runAction(
        store,
        () => store.startCareer(driverId),
        () => play('calendar'),
      );
    };
    // Next race, offered only to a player with a seat, plans the race first; Start race there runs it.
    const nextRace = () => dispatch({ kind: 'show', screen: 'race-strategy' });
    // Sim race runs the race at once, with the player's car, if racing, on its team plan.
    const simRace = () => {
      runAction(
        store,
        () => store.nextRace(),
        () => dispatch({ kind: 'race-run' }),
      );
    };
    const startRace = (plan: Strategy) => {
      runAction(
        store,
        () => store.nextRace(plan),
        () => dispatch({ kind: 'race-run' }),
      );
    };
    const openRace = (round: number) => dispatch({ kind: 'open-race', round });
    const simToSeasonEnd = () => {
      runAction(
        store,
        () => store.simToSeasonEnd(),
        () => play('standings'),
      );
    };
    const simSeasons = () => {
      runAction(
        store,
        () => store.simSeasons(DEBUG_SIM_SEASONS),
        () => play('history'),
      );
    };
    // A player on the market decides on their offers first; signing or sitting out starts the season.
    const nextSeason = () => {
      if (game && playerMarketOf(game)) {
        dispatch({ kind: 'open-offers' });
        return;
      }
      runAction(
        store,
        () => store.nextSeason(),
        () => play('calendar'),
      );
    };
    const sign = (teamId: string) => {
      runAction(
        store,
        () => store.nextSeason({ kind: 'sign', teamId }),
        () => play('calendar'),
      );
    };
    const sitOut = () => {
      runAction(
        store,
        () => store.nextSeason(SIT_OUT),
        () => play('calendar'),
      );
    };
    // Retiring keeps the current screen: the season is over and Next season goes on from there.
    const retire = () => runAction(store, () => store.retire());

    switch (screen) {
      case 'menu':
        return (
          <MainMenu
            onNewGame={show(career ? 'confirm-new-game' : 'choose-driver')}
            onContinue={career ? () => play('calendar') : undefined}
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
        if (!career || !viewedSeason) return null;
        return (
          <Calendar
            year={viewedSeason.year}
            years={years}
            currentYear={isCurrent}
            onYear={pickYear}
            {...playerSeat(career, viewedSeason)}
            rounds={calendarView(career, viewedSeason)}
            busy={saving}
            onNextRace={nextRace}
            onSimRace={simRace}
            onSimToSeasonEnd={simToSeasonEnd}
            onStandings={show('standings')}
            onHistory={show('history')}
            onRecords={show('records')}
            onFreeAgents={show('free-agents')}
            onRetiredDrivers={show('retired-drivers')}
            onRookies={show('rookies')}
            onTransfers={show('transfers')}
            onSimSeasons={simSeasons}
            onMenu={show('menu')}
            onRace={openRace}
            onDriver={openDriver}
            onNextSeason={nextSeason}
            onRetire={retire}
          />
        );
      case 'race-strategy': {
        const upcoming = game && upcomingRaceWeekendOf(game);
        if (!career || !upcoming) return null;
        return (
          <RaceStrategy
            key={`${career.season.year}-${upcoming.round}`}
            view={raceStrategyView(career, upcoming)}
            checkPlan={(plan) => checkPlan(career, upcoming, plan)}
            busy={saving}
            onStart={startRace}
            onBack={show('calendar')}
            onDriver={openDriver}
            onTeam={openTeam}
          />
        );
      }
      case 'race-result': {
        const race =
          career &&
          viewedSeason &&
          raceResultView(career, raceRound ?? viewedSeason.results.length, viewedSeason);
        if (!race) return null;
        return (
          <RaceResult
            race={race}
            onCalendar={show('calendar')}
            onStandings={show('standings')}
            onDriver={openDriver}
            onTeam={openTeam}
          />
        );
      }
      case 'standings': {
        if (!career) return null;
        const { driverName, canRetire } = playerSeat(career);
        return (
          <Standings
            standings={standingsView(career, viewedSeason)}
            years={years}
            currentYear={isCurrent}
            onYear={pickYear}
            busy={saving}
            onCalendar={show('calendar')}
            onDriver={openDriver}
            onTeam={openTeam}
            onNextSeason={nextSeason}
            driverName={driverName}
            canRetire={isCurrent && canRetire}
            onRetire={retire}
          />
        );
      }
      case 'offers': {
        const playerMarket = game && playerMarketOf(game);
        if (!career || !playerMarket) return null;
        return (
          <Offers
            view={offersView(career, playerMarket)}
            busy={saving}
            onSign={sign}
            onSitOut={sitOut}
            onBack={() => dispatch({ kind: 'leave-offers' })}
            onDriver={openDriver}
            onTeam={openTeam}
          />
        );
      }
      case 'history':
        if (!career) return null;
        return (
          <History
            rows={historyView(career)}
            onDriver={openDriver}
            onTeam={openTeam}
            onYear={openYearStandings}
            onBack={show('calendar')}
          />
        );
      case 'records':
        if (!career) return null;
        return (
          <Records
            tables={recordsView(career)}
            onDriver={openDriver}
            onTeam={openTeam}
            onBack={show('calendar')}
          />
        );
      case 'free-agents':
        if (!career) return null;
        return (
          <FreeAgents
            view={freeAgentsView(career)}
            onDriver={openDriver}
            onTeam={openTeam}
            onBack={show('calendar')}
          />
        );
      case 'retired-drivers':
        if (!career) return null;
        return (
          <RetiredDrivers
            rows={retiredDriversView(career)}
            onDriver={openDriver}
            onTeam={openTeam}
            onBack={show('calendar')}
          />
        );
      case 'rookies':
        if (!career) return null;
        return (
          <Rookies
            rows={rookiesView(career)}
            onDriver={openDriver}
            onTeam={openTeam}
            onBack={show('calendar')}
          />
        );
      case 'transfers':
        if (!career) return null;
        return (
          <Transfers
            rows={transfersView(career)}
            onDriver={openDriver}
            onTeam={openTeam}
            onBack={show('calendar')}
          />
        );
    }
  }
}
