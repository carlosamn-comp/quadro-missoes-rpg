import { useState } from 'react';

// The head bootstrap in index.html reads this same key before the first paint.
const THEME_STORAGE_KEY = 'quest-board-theme';

export function useTheme() {
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));

  const toggleTheme = () => {
    const nextIsDark = !isDark;
    document.documentElement.classList.toggle('dark', nextIsDark);
    setIsDark(nextIsDark);

    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextIsDark ? 'dark' : 'light');
    } catch {
      // The theme still works for this page when storage is blocked or full.
    }
  };

  return { isDark, toggleTheme };
}
