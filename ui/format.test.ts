import { describe, expect, it } from 'vitest';
import {
  carRating,
  decimal,
  NO_VALUE,
  percent,
  placesChange,
  position,
  rating,
  signed,
} from './format';

describe('format', () => {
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

  it('writes places gained and lost with their sign', () => {
    expect(placesChange(3)).toBe('+3');
    expect(placesChange(-2)).toBe('-2');
    expect(placesChange(0)).toBe('0');
    expect(placesChange(null)).toBe(NO_VALUE);
  });

  it('writes car ratings with one decimal', () => {
    expect(carRating(91.14)).toBe('91.1');
    expect(carRating(78)).toBe('78.0');
  });

  it('writes ratings and skills as whole numbers', () => {
    expect(rating(90.72)).toBe('91');
    expect(rating(84.4)).toBe('84');
    expect(rating(94)).toBe('94');
  });

  it('writes positions, marking ones that can still change', () => {
    expect(position(3)).toBe('P3');
    expect(position(3, false)).toBe('P3 (running)');
    expect(position(null)).toBe(NO_VALUE);
  });
});
