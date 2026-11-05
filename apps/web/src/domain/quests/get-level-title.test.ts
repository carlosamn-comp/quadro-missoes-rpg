import { describe, expect, it } from 'vitest';
import { getLevelTitle } from './get-level-title';

describe('getLevelTitle', () => {
  it.each([
    { level: 1, title: 'Recruta' },
    { level: 2, title: 'Aventureiro' },
    { level: 3, title: 'Herói' },
    { level: 4, title: 'Herói' },
    { level: 5, title: 'Lenda' },
    { level: 10, title: 'Lenda' },
  ])('returns $title for level $level', ({ level, title }) => {
    expect(getLevelTitle(level)).toBe(title);
  });
});
