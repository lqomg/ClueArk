import { useEffect, useState } from 'react';
import { WORKSPACE_BREAKPOINTS } from '@/workspace/constants';

const DESKTOP_QUERY = `(min-width: ${WORKSPACE_BREAKPOINTS.desktopMin}px)`;

function matches(query: string, fallback: boolean): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return fallback;
  }
  return window.matchMedia(query).matches;
}

/** Experience shell: desktop workspace vs mobile nav (≥768) */
export function useExperienceShell(): 'desktop' | 'mobile' {
  const [desktop, setDesktop] = useState(() => matches(DESKTOP_QUERY, true));

  useEffect(() => {
    const mql = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setDesktop(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return desktop ? 'desktop' : 'mobile';
}
