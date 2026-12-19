/**
 * Where the player is in the app: the open screen and everything that decides what it shows.
 * A plain reducer with no React and no game state, so every navigation rule can be tested on
 * its own. App dispatches these actions and renders whatever the state says.
 */
import { openProfile, type Profile } from './profileStack';

export type ScreenName =
  | 'menu'
  | 'confirm-new-game'
  | 'choose-driver'
  | 'calendar'
  | 'race-strategy'
  | 'race-result'
  | 'standings'
  | 'offers'
  | 'history'
  | 'records'
  | 'free-agents'
  | 'retired-drivers'
  | 'rookies'
  | 'transfers';

export interface Navigation {
  readonly screen: ScreenName;
  /**
   * Driver and team profiles open over the screen and over each other, a few at most and never
   * twice (see openProfile). The last one is shown.
   */
  readonly profiles: readonly Profile[];
  /** The season shown on Calendar, Standings and Race result; null shows the current one. */
  readonly viewedYear: number | null;
  /** Where Back on Offers returns to: the screen whose Next season opened it. */
  readonly offersOpenedFrom: ScreenName;
  /** The round shown on Race result; null shows the latest race. */
  readonly raceRound: number | null;
}

export const START: Navigation = {
  screen: 'menu',
  profiles: [],
  viewedYear: null,
  offersOpenedFrom: 'standings',
  raceRound: null,
};

export type NavigationAction =
  /** Opens a screen, closing every profile. */
  | { readonly kind: 'show'; readonly screen: ScreenName }
  /** Opens a screen after playing the game, which always returns to the current season. */
  | { readonly kind: 'play'; readonly screen: ScreenName }
  /** Shows the race just run, in the current season. */
  | { readonly kind: 'race-run' }
  /** Shows one round of the season on view. */
  | { readonly kind: 'open-race'; readonly round: number }
  /** Picks the season on view. `currentYear` is the career's current season, if any. */
  | { readonly kind: 'pick-year'; readonly year: number; readonly currentYear: number | undefined }
  /** Shows a season's standings from anywhere, closing every profile. */
  | {
      readonly kind: 'open-year-standings';
      readonly year: number;
      readonly currentYear: number | undefined;
    }
  | { readonly kind: 'open-profile'; readonly profile: Profile }
  /** Closes the top profile. */
  | { readonly kind: 'back' }
  /** Closes every profile. */
  | { readonly kind: 'close-profiles' }
  /** Opens the player's offers, remembering the screen to go back to. */
  | { readonly kind: 'open-offers' }
  /** Back from the offers, without deciding. */
  | { readonly kind: 'leave-offers' };

/* The current season is shown as null, so it follows the career when a new season starts. */
const viewing = (year: number, currentYear: number | undefined) =>
  year === currentYear ? null : year;

export function navigate(state: Navigation, action: NavigationAction): Navigation {
  switch (action.kind) {
    case 'show':
      return { ...state, screen: action.screen, profiles: [] };
    case 'play':
      return { ...state, screen: action.screen, viewedYear: null };
    case 'race-run':
      return { ...state, screen: 'race-result', viewedYear: null, raceRound: null };
    case 'open-race':
      return { ...state, screen: 'race-result', raceRound: action.round };
    case 'pick-year':
      return { ...state, viewedYear: viewing(action.year, action.currentYear) };
    case 'open-year-standings':
      return {
        ...state,
        screen: 'standings',
        profiles: [],
        viewedYear: viewing(action.year, action.currentYear),
      };
    case 'open-profile':
      return { ...state, profiles: openProfile(state.profiles, action.profile) };
    case 'back':
      return { ...state, profiles: state.profiles.slice(0, -1) };
    case 'close-profiles':
      return { ...state, profiles: [] };
    case 'open-offers':
      return { ...state, screen: 'offers', offersOpenedFrom: state.screen };
    case 'leave-offers':
      return { ...state, screen: state.offersOpenedFrom, profiles: [] };
  }
}
