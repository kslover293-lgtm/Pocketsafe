import { useEffect, useState } from 'react';

export function useTheme() {
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('pocketsafe_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      window.localStorage.setItem('pocketsafe_theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('pocketsafe_theme', 'light');
    }
  }, [dark]);

  return {
    dark,
    toggleTheme: () => setDark((prev) => !prev),
  };
}
