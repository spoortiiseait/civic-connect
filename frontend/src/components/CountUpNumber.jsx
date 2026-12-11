import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';

export function CountUpNumber({ value = 0, duration = 350 }) {
  const shouldReduceMotion = useReducedMotion();
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    if (shouldReduceMotion || target === 0) {
      setDisplay(target);
      return;
    }

    let frameId;
    const start = performance.now();
    const isFloat = !Number.isInteger(target);

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;
      setDisplay(isFloat ? Number(current.toFixed(1)) : Math.round(current));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target, duration, shouldReduceMotion]);

  return <span>{display}</span>;
}
