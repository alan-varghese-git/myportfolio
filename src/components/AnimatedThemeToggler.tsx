/*
 * From Uiverse.io by Yaya12085 - https://uiverse.io/Yaya12085/bright-dolphin-91
 * MIT License, Copyright (c) Yaya12085 (Yaya Mohamed)
 */
import { useCallback, useId, useRef } from 'react';
import { flushSync } from 'react-dom';

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

interface AnimatedThemeTogglerProps {
  isLight: boolean;
  onToggle: (nextLight: boolean) => void;
  duration?: number;
}

export function AnimatedThemeToggler({
  isLight,
  onToggle,
  duration = 450,
}: AnimatedThemeTogglerProps) {
  const inputId = useId();
  const labelRef = useRef<HTMLLabelElement | null>(null);

  const handleToggle = useCallback(async () => {
    const nextLight = !isLight;
    const doc = document as ViewTransitionDocument;
    const label = labelRef.current;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!label || !doc.startViewTransition || reduceMotion) {
      onToggle(nextLight);
      return;
    }

    const { top, left, width, height } = label.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        onToggle(nextLight);
      });
    });

    try {
      await transition.ready;
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${maxRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration,
          easing: 'ease-in-out',
          pseudoElement: '::view-transition-new(root)',
        }
      );
    } catch {
      // Transition was interrupted or skipped; theme state is already applied
    }
  }, [duration, isLight, onToggle]);

  return (
    <div className="uiverse-theme-switch">
      <div className="uiverse-theme-scale">
        <input
          type="checkbox"
          id={inputId}
          className="uiverse-theme-checkbox"
          role="switch"
          checked={isLight}
          aria-checked={isLight}
          aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
          onChange={handleToggle}
        />
        <label
          ref={labelRef}
          htmlFor={inputId}
          className="uiverse-theme-label"
          title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
        />
      </div>
    </div>
  );
}
