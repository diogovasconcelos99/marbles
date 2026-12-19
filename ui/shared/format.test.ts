import { describe, expect, it } from 'vitest';
import {
  championMark,
  championTitle,
  debutLine,
  decimal,
  gapToLeader,
  NO_VALUE,
  ordinal,
  percent,
  placesChange,
  playerStatusLine,
  position,
  rating,
  RETIREMENT_DETAILS,
  RETIREMENT_REASON_LABELS,
  secondsBehind,
  signed,
  versus,
} from './format';

describe('format', () => {
  it('writes ranks as ordinals, with the teens ending in "th"', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '101st',
      '111th',
    ]);
  });

  it('writes shares as percentages', () => {
    expect(percent(0.885)).toBe('89%');
    expect(percent(0.885, 1)).toBe('88.5%');
    expect(percent(1)).toBe('100%');
  });

  it('writes decimals and signed offsets', () => {
    expect(decimal(5.26)).toBe('5.3');
    expect(decimal(null)).toBe(NO_VALUE);
    expect(signed(1.25)).toBe('+1.3');
    expect(signed(-0.5)).toBe('-0.5');
    expect(signed(0)).toBe('+0.0');
  });

  it('writes seconds behind with their sign, and nothing below a twentieth as +0.0', () => {
    expect(secondsBehind(1.26)).toBe('+1.3 s');
    expect(secondsBehind(-0.4)).toBe('-0.4 s');
    expect(secondsBehind(-0.04)).toBe('+0.0 s');
    expect(secondsBehind(0)).toBe('+0.0 s');
    expect(secondsBehind(null)).toBe(NO_VALUE);
  });

  it('writes a head-to-head as ahead - behind', () => {
    expect(versus(13, 10)).toBe('13 - 10');
    expect(versus(0, 0)).toBe('0 - 0');
  });

  it('marks and names champions by their number of titles', () => {
    expect(championMark(0)).toBe('');
    expect(championMark(1)).toBe('WC');
    expect(championMark(3)).toBe('3× WC');
    expect(championTitle(1)).toBe('Champion');
    expect(championTitle(3)).toBe('3-time champion');
  });

  it('writes places gained and lost with their sign', () => {
    expect(placesChange(3)).toBe('+3');
    expect(placesChange(-2)).toBe('-2');
    expect(placesChange(0)).toBe('0');
    expect(placesChange(null)).toBe(NO_VALUE);
  });

  it('writes car ratings and driver paces with one decimal', () => {
    expect(rating(91.14)).toBe('91.1');
    expect(rating(84.46)).toBe('84.5');
    expect(rating(78)).toBe('78.0');
  });

  it('writes positions, marking ones that can still change', () => {
    expect(position(3)).toBe('P3');
    expect(position(3, false)).toBe('P3 (running)');
    expect(position(null)).toBe(NO_VALUE);
  });

  it('says when a driver was generated and debuted', () => {
    expect(debutLine(2027, 2028)).toBe('Prospect since 2027, debut in 2028.');
    expect(debutLine(2027, null)).toBe('Prospect since 2027.');
    expect(debutLine(null, 2019)).toBe('Debut in 2019.');
    expect(debutLine(null, null)).toBe('');
  });

  it.each([
    ['Alpha', null, true, 'Racing as Ana for Alpha.'],
    ['Alpha', null, false, 'Raced as Ana for Alpha.'],
    [null, null, true, 'Ana is without a seat this season, as a free agent.'],
    [null, null, false, 'Ana was without a seat this season, as a free agent.'],
    [null, 2029, true, 'Ana retired after the 2029 season.'],
    [null, 2029, false, 'Ana retired after the 2029 season.'],
    ['Alpha', 2030, true, 'Racing as Ana for Alpha. Retires after this season.'],
    ['Alpha', 2030, false, 'Raced as Ana for Alpha. Retired after this season.'],
    [
      null,
      2030,
      true,
      'Ana is without a seat this season, as a free agent. Retires after this season.',
    ],
  ] as const)(
    'playerStatusLine in 2030 with team %s, retired after %s, current season %s: %s',
    (teamName, retiredAfter, currentSeason, line) => {
      expect(
        playerStatusLine({ driverName: 'Ana', teamName, retiredAfter, year: 2030, currentSeason }),
      ).toBe(line);
    },
  );

  it('explains every retirement reason, in a label and after "Retired after 2030"', () => {
    expect(RETIREMENT_REASON_LABELS).toEqual({
      age: 'Age',
      seatless: 'No seat',
      voluntary: 'By choice',
    });
    expect(RETIREMENT_DETAILS).toEqual({
      age: '',
      seatless: ', after too many winters without a seat',
      voluntary: ', by choice',
    });
  });

  it('writes gaps to the winner in seconds under a minute, and in minutes from one on', () => {
    expect([0, 0.04, 12.345, 59.94, 59.96, 62.349, 204.6, 600].map(gapToLeader)).toEqual([
      '+0.0 s',
      '+0.0 s',
      '+12.3 s',
      '+59.9 s',
      '+1:00.0',
      '+1:02.3',
      '+3:24.6',
      '+10:00.0',
    ]);
  });
});
