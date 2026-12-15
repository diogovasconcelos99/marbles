import { useState } from 'react';
import {
  careerSeason,
  careerSeasons,
  loadSeedWorld,
  SEED_YEAR,
  SIT_OUT,
  upcomingPlayerMarket,
} from '../engine';
import { calendarView } from './calendarView';
import { freeAgentsView } from './freeAgentsView';
import { SaveWarning } from './components/SaveWarning';
import { teamOptions } from './driverOptions';
import type { GameStore } from './gameStore';
import { playerSeat } from './playerSeat';
import { raceResultView } from './raceResultView';
import { retiredDriversView } from './retiredDriversView';
import { rookiesView } from './rookiesView';
import { transfersView } from './transfersView';
import { BrokenSave } from './screens/BrokenSave';
import { Calendar } from './screens/Calendar';
import { ChooseDriver } from './screens/ChooseDriver';
import { ConfirmNewGame } from './screens/ConfirmNewGame';
import { Loading } from './screens/Loading';
import { MainMenu } from './screens/MainMenu';
import { Offers } from './screens/Offers';
import { offersView } from './offersView';
import { RaceResult } from './screens/RaceResult';
import { openProfile, profileKey, type Profile } from './profileStack';
import { DriverProfile } from './screens/DriverProfile';
import { TeamProfile } from './screens/TeamProfile';
import { History } from './screens/History';
import { FreeAgents } from './screens/FreeAgents';
import { Records } from './screens/Records';
import { RetiredDrivers } from './screens/RetiredDrivers';
import { Rookies } from './screens/Rookies';
import { Transfers } from './screens/Transfers';
import { Standings } from './screens/Standings';
import { standingsView } from './standingsView';
import { runAction } from './storeAction';
import { driverProfileView, historyView, recordsView, teamProfileView } from './statsView';
import { useStoreState } from './useStoreState';

type ScreenName =
  | 'menu'
  | 'confirm-new-game'
  | 'choose-driver'
  | 'calendar'
  | 'race-result'
  | 'standings'
  | 'offers'
  | 'history'
  | 'records'
  | 'free-agents'
  | 'retired-drivers'
  | 'rookies'
  | 'transfers';

/** How many seasons the debug button on the calendar completes. */
const DEBUG_SIM_SEASONS = 10;

// The grid offered on Choose driver. An existing career uses its own copy of the world instead.
const teams = teamOptions(loadSeedWorld(), SEED_YEAR);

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
  /*
   * Driver and team profiles open over the current screen and over each other, a few at most and
   * never twice (see openProfile). Back closes the top one; Close closes them all.
   */
  const [profiles, setProfiles] = useState<readonly Profile[]>([]);
  // The season shown on Calendar, Standings and Race result; null shows the current one.
  const [viewedYear, setViewedYear] = useState<number | null>(null);
  // Where Back on Offers returns to: the screen whose Next season opened it.
  const [offersOpenedFrom, setOffersOpenedFrom] = useState<ScreenName>('standings');
  // The round shown on Race result; null shows the latest race.
  const [raceRound, setRaceRound] = useState<number | null>(null);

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
    const show = (next: ScreenName) => () => {
      setProfiles([]);
      setScreen(next);
    };
    // Playing the game always returns to the current season.
    const play = (next: ScreenName) => {
      setViewedYear(null);
      setScreen(next);
    };
    const viewedSeason =
      (career && viewedYear !== null && careerSeason(career, viewedYear)) || career?.season;
    const isCurrent = viewedSeason === career?.season;
    const years = career ? careerSeasons(career).map((s) => s.year) : [];
    const pickYear = (year: number) => setViewedYear(year === career?.season.year ? null : year);
    // Also closes any open profile, so a year picked inside one shows its standings.
    const openYearStandings = (year: number) => {
      pickYear(year);
      setProfiles([]);
      setScreen('standings');
    };
    const open = (profile: Profile) => setProfiles((open) => openProfile(open, profile));
    const openDriver = (id: string) => open({ kind: 'driver', id });
    const openTeam = (id: string) => open({ kind: 'team', id });
    const back = () => setProfiles((open) => open.slice(0, -1));
    const close = () => setProfiles([]);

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
    const nextRace = () => {
      runAction(
        store,
        () => store.nextRace(),
        () => {
          setRaceRound(null);
          play('race-result');
        },
      );
    };
    const openRace = (round: number) => {
      setRaceRound(round);
      setScreen('race-result');
    };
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
      if (game && upcomingPlayerMarket(game)) {
        setOffersOpenedFrom(screen);
        setScreen('offers');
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
        const playerMarket = game && upcomingPlayerMarket(game);
        if (!career || !playerMarket) return null;
        return (
          <Offers
            view={offersView(career, playerMarket)}
            busy={saving}
            onSign={sign}
            onSitOut={sitOut}
            onBack={show(offersOpenedFrom)}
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
