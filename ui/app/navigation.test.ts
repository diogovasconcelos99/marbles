import { describe, expect, it } from 'vitest';
import { navigate, START, type Navigation, type NavigationAction } from './navigation';
import type { Profile } from './profileStack';

const ana: Profile = { kind: 'driver', id: 'ana' };
const alpha: Profile = { kind: 'team', id: 'alpha' };

/** The navigation after these actions, from the start or from `state`. */
const after = (actions: readonly NavigationAction[], state: Navigation = START) =>
  actions.reduce(navigate, state);

describe('navigate', () => {
  it('starts on the main menu, showing the current season and the latest race', () => {
    expect(START).toEqual({
      screen: 'menu',
      profiles: [],
      viewedYear: null,
      offersOpenedFrom: 'standings',
      raceRound: null,
    });
  });

  describe('screens', () => {
    it('opens a screen, closing every profile but keeping the season on view', () => {
      const state = after([
        { kind: 'pick-year', year: 2026, currentYear: 2028 },
        { kind: 'open-profile', profile: ana },
        { kind: 'show', screen: 'history' },
      ]);

      expect(state).toMatchObject({ screen: 'history', profiles: [], viewedYear: 2026 });
    });

    it('returns to the current season after playing, keeping any open profile', () => {
      const state = after([
        { kind: 'pick-year', year: 2026, currentYear: 2028 },
        { kind: 'play', screen: 'standings' },
      ]);

      expect(state).toMatchObject({ screen: 'standings', viewedYear: null });
    });
  });

  describe('races', () => {
    it('shows the race just run in the current season, not a round picked before', () => {
      const state = after([
        { kind: 'pick-year', year: 2026, currentYear: 2028 },
        { kind: 'open-race', round: 2 },
        { kind: 'race-run' },
      ]);

      expect(state).toMatchObject({ screen: 'race-result', viewedYear: null, raceRound: null });
    });

    it('opens a round of the season on view', () => {
      const state = after([
        { kind: 'pick-year', year: 2026, currentYear: 2028 },
        { kind: 'open-race', round: 3 },
      ]);

      expect(state).toMatchObject({ screen: 'race-result', viewedYear: 2026, raceRound: 3 });
    });
  });

  describe('seasons', () => {
    it('views a past season, and the current one as null so it follows the career', () => {
      expect(after([{ kind: 'pick-year', year: 2026, currentYear: 2028 }]).viewedYear).toBe(2026);
      expect(after([{ kind: 'pick-year', year: 2028, currentYear: 2028 }]).viewedYear).toBeNull();
    });

    it('treats any year as past without a career', () => {
      expect(after([{ kind: 'pick-year', year: 2026, currentYear: undefined }]).viewedYear).toBe(
        2026,
      );
    });

    it("opens a season's standings from inside a profile, closing the profiles", () => {
      const state = after([
        { kind: 'show', screen: 'history' },
        { kind: 'open-profile', profile: ana },
        { kind: 'open-year-standings', year: 2027, currentYear: 2028 },
      ]);

      expect(state).toMatchObject({ screen: 'standings', profiles: [], viewedYear: 2027 });
    });
  });

  describe('profiles', () => {
    it('stacks profiles over the screen, as openProfile does', () => {
      const state = after([
        { kind: 'show', screen: 'calendar' },
        { kind: 'open-profile', profile: ana },
        { kind: 'open-profile', profile: alpha },
        { kind: 'open-profile', profile: ana },
      ]);

      expect(state).toMatchObject({ screen: 'calendar', profiles: [ana] });
    });

    it('closes the top profile on back, and all of them on close', () => {
      const opened = after([
        { kind: 'open-profile', profile: ana },
        { kind: 'open-profile', profile: alpha },
      ]);

      expect(navigate(opened, { kind: 'back' }).profiles).toEqual([ana]);
      expect(navigate(opened, { kind: 'close-profiles' }).profiles).toEqual([]);
      expect(navigate(START, { kind: 'back' }).profiles).toEqual([]);
    });
  });

  describe('offers', () => {
    it('opens the offers and goes back to the screen they were opened from', () => {
      const fromCalendar = after([{ kind: 'show', screen: 'calendar' }, { kind: 'open-offers' }]);

      expect(fromCalendar).toMatchObject({ screen: 'offers', offersOpenedFrom: 'calendar' });
      expect(navigate(fromCalendar, { kind: 'leave-offers' }).screen).toBe('calendar');
      expect(
        after([
          { kind: 'show', screen: 'standings' },
          { kind: 'open-offers' },
          { kind: 'leave-offers' },
        ]).screen,
      ).toBe('standings');
    });

    it('closes any profile opened from the offers when going back', () => {
      const state = after([
        { kind: 'show', screen: 'standings' },
        { kind: 'open-offers' },
        { kind: 'open-profile', profile: alpha },
        { kind: 'leave-offers' },
      ]);

      expect(state).toMatchObject({ screen: 'standings', profiles: [] });
    });
  });

  it('never changes the state it is given', () => {
    const state = after([{ kind: 'open-profile', profile: ana }]);
    const copy = structuredClone(state);

    navigate(state, { kind: 'show', screen: 'records' });
    navigate(state, { kind: 'back' });

    expect(state).toEqual(copy);
  });
});
