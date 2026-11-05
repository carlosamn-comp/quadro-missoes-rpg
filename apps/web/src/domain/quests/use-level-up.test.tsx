import { act, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLevelUp } from './use-level-up';

function renderLevelUp(level: number, isReady = true) {
  return renderHook(({ level, isReady }) => useLevelUp(level, isReady), {
    initialProps: { level, isReady },
    wrapper: ({ children }) => <StrictMode>{children}</StrictMode>,
  });
}

describe('useLevelUp', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each([1, 3, 5])('returns null on first load at level %i, including Strict Mode', level => {
    const { result } = renderLevelUp(level);

    expect(result.current).toBeNull();
  });

  it('uses the first ready level as its baseline and ignores earlier loading or retry changes', () => {
    const { result, rerender } = renderLevelUp(1, false);
    expect(result.current).toBeNull();

    rerender({ level: 3, isReady: false });
    expect(result.current).toBeNull();
    rerender({ level: 1, isReady: false });
    expect(result.current).toBeNull();
    rerender({ level: 3, isReady: true });
    expect(result.current).toBeNull();

    rerender({ level: 4, isReady: true });
    expect(result.current).toBe('Subiu para o nível 4: Herói!');
  });

  it.each([
    { previousLevel: 1, level: 2, title: 'Aventureiro' },
    { previousLevel: 2, level: 3, title: 'Herói' },
    { previousLevel: 3, level: 4, title: 'Herói' },
    { previousLevel: 4, level: 5, title: 'Lenda' },
    { previousLevel: 2, level: 5, title: 'Lenda' },
  ])(
    'returns the celebration message when level increases from $previousLevel to $level',
    ({ previousLevel, level, title }) => {
      const { result, rerender } = renderLevelUp(previousLevel);

      rerender({ level, isReady: true });

      expect(result.current).toBe(`Subiu para o nível ${level}: ${title}!`);
    },
  );

  it('returns null when level decreases', () => {
    const { result, rerender } = renderLevelUp(3);

    rerender({ level: 2, isReady: true });

    expect(result.current).toBeNull();
  });

  it('returns null when level stays unchanged', () => {
    const { result, rerender } = renderLevelUp(2);

    rerender({ level: 2, isReady: true });

    expect(result.current).toBeNull();
  });

  it('keeps its baseline through refetches and celebrates optimistic level increases', () => {
    const { result, rerender } = renderLevelUp(2);
    rerender({ level: 2, isReady: false });
    expect(result.current).toBeNull();

    rerender({ level: 3, isReady: false });
    expect(result.current).toBe('Subiu para o nível 3: Herói!');

    rerender({ level: 3, isReady: true });
    expect(result.current).toBe('Subiu para o nível 3: Herói!');
  });

  it('clears the message on level loss and celebrates reaching that level again', () => {
    const { result, rerender } = renderLevelUp(2);
    rerender({ level: 3, isReady: true });
    expect(result.current).toBe('Subiu para o nível 3: Herói!');

    rerender({ level: 2, isReady: true });
    expect(result.current).toBeNull();
    expect(vi.getTimerCount()).toBe(0);

    rerender({ level: 3, isReady: true });
    expect(result.current).toBe('Subiu para o nível 3: Herói!');
  });

  it('expires the message after five seconds without restarting it on rerenders or readiness changes', () => {
    const { result, rerender } = renderLevelUp(1);
    rerender({ level: 2, isReady: true });

    act(() => vi.advanceTimersByTime(4000));
    rerender({ level: 2, isReady: false });
    rerender({ level: 2, isReady: true });
    act(() => vi.advanceTimersByTime(999));
    expect(result.current).toBe('Subiu para o nível 2: Aventureiro!');

    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBeNull();

    rerender({ level: 2, isReady: true });
    expect(result.current).toBeNull();
  });

  it('keeps the latest celebration for five seconds when levels increase in quick succession', () => {
    const { result, rerender } = renderLevelUp(1);
    rerender({ level: 2, isReady: true });
    act(() => vi.advanceTimersByTime(4000));

    rerender({ level: 3, isReady: true });
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe('Subiu para o nível 3: Herói!');

    act(() => vi.advanceTimersByTime(4000));
    expect(result.current).toBeNull();
  });

  it('cancels the dismissal timer when unmounted', () => {
    const { result, rerender, unmount } = renderLevelUp(1);
    rerender({ level: 2, isReady: true });
    expect(result.current).toBe('Subiu para o nível 2: Aventureiro!');

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
