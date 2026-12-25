import { useEffect, useRef } from 'preact/hooks';
import { abs } from '@fluxio/core/number/abs';
import { clamp } from '@fluxio/core/number/clamp';
import { max } from '@fluxio/core/number/max';
import { min } from '@fluxio/core/number/min';
import { round } from '@fluxio/core/number/round';
import { sign } from '@fluxio/core/number/sign';
import { toFloat } from '@fluxio/core/cast/toNumber';
import { toStr } from '@fluxio/core/cast/toString';
import { stopEvent } from '@fluxio/core/html/stopEvent';
import { onEvent } from '@fluxio/core/html/onEvent';
import { onDragEvent } from '@fluxio/core/html/onDragEvent';
import { combineOffs } from '@fluxio/core/async/combineOffs';
import { cls } from '@fluxio/core/html/cls';
import './FieldJoystick.css';

/** Réglages d'un Field `int` / `float` (prop `number` du Field, `true` = valeurs par défaut). */
export interface NumberOptions {
  min?: number;
  max?: number;
  /** Pas d'une touche ↑ / ↓ ou d'un cran de molette. Défaut : 1 en `int`, 0.1 en `float`. */
  step?: number;
  /**
   * Arrondi de la valeur, en nombre de décimales (`round` de fluxio) ; négatif pour arrondir aux dizaines, centaines…
   * Garder un `step` au moins égal à l'arrondi (ex : `round: -1` avec `step: 10`), sinon un pas est arrondi à zéro.
   * Défaut : 0 en `int`, 2 en `float`.
   */
  round?: number;
  /** Affiche le joystick. Défaut : `true`. */
  handle?: boolean;
  /** Vitesse du glisser : à 10, la valeur double chaque seconde à 100 px du point d'appui. Défaut : 10. */
  speed?: number;
}

const DEAD_ZONE = 4; // px : en deçà, la valeur ne bouge pas et c'est un clic
const WHEEL_STEP = 40; // px de molette par pas, au plus un pas par cran : le pavé tactile cumule ses petits défilements
const REACH = 4; // course du point dans le cercle, atteinte à 100 px du point d'appui

interface Gesture {
  /** Distance depuis le point d'appui, x et y cumulés : > 0 vers la droite ou le haut. */
  d: number;
  acc: number;
  last: number;
  raf: number;
}

/**
 * Joystick d'un Field numérique. Il modifie l'<input> voisin et émet `input`, comme une saisie.
 * - appui puis glisser vers le haut / la droite (ou le bas / la gauche) : la valeur est multipliée (ou divisée) tant
 *   qu'on tient, plus vite en s'éloignant du point d'appui ; le point du joystick suit le glisser ;
 * - molette sur le joystick : ± 1 pas par cran ; ↑ / ↓ dans le champ ; clic : focus du champ.
 */
export const FieldJoystick = ({ type, options }: { type: 'int' | 'float'; options: true | NumberOptions }) => {
  const {
    min: lo,
    max: hi,
    step = type === 'int' ? 1 : 0.1,
    round: digits = type === 'int' ? 0 : 2,
    handle = true,
    speed = 10,
  } = options === true ? {} : options;
  const ref = useRef<HTMLSpanElement>(null);
  const dot = useRef<SVGCircleElement>(null);

  const input = () => ref.current?.parentElement?.querySelector('input');
  const get = () => toFloat(input()?.value) ?? clamp(0, lo, hi);
  const set = (value: number) => {
    const el = input();
    const next = toStr(clamp(round(value, digits), lo, hi));
    if (!el || el.value === next) return;
    el.value = next;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };

  useEffect(() => {
    const el = input();
    if (!el) return;
    let g: Gesture | undefined;
    let wheelZ = 0; // z de la molette au dernier pas

    /** Place le point du joystick dans la direction (x, y), au bord du cercle à 100 px. */
    const pull = (x = 0, y = 0) => {
      const k = REACH / max(100, Math.hypot(x, y));
      dot.current?.style.setProperty('transform', `translate(${x * k}px, ${y * k}px)`);
    };

    const stop = () => {
      if (g) cancelAnimationFrame(g.raf);
      g = undefined;
      pull();
    };

    const tick = (now: number) => {
      if (!g) return;
      const dt = min(0.1, (now - g.last) / 1000);
      const d = (sign(g.d) * max(0, abs(g.d) - DEAD_ZONE)) / 100; // centaines de px
      g.last = now;
      if (d) {
        // ×2^(speed/10) par seconde à 100 px, avec un plancher pour ne pas rester bloqué à 0
        g.acc += max(abs(g.acc), speed * step) * (2 ** ((speed / 10) * d * dt) - 1);
        set((g.acc = clamp(g.acc, lo, hi)));
      }
      g.raf = requestAnimationFrame(tick);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const dir =
        e.key === 'ArrowUp' ? 1
        : e.key === 'ArrowDown' ? -1
        : 0;
      if (!dir) return;
      stopEvent(e);
      set(get() + dir * step);
    };

    return combineOffs(
      stop,
      onEvent(el, 'keydown', onKeyDown),
      onDragEvent(ref.current, {
        threshold: DEAD_ZONE,
        start: ({ e, z }) => {
          if (e.type === 'wheel') wheelZ = z;
          else g = { d: 0, acc: get(), last: performance.now(), raf: requestAnimationFrame(tick) };
        },
        move: ({ e, dx, dy, z, dz }) => {
          if (e.type !== 'wheel') {
            if (g) g.d = dx - dy;
            pull(dx, dy);
          } else if (!g) {
            // molette hors glisser, vers le haut : +
            pull(0, dz);
            if (abs(z - wheelZ) < WHEEL_STEP) return;
            set(get() + sign(wheelZ - z) * step);
            wheelZ = z;
          }
        },
        end: ({ e, moved }) => {
          if (!moved && e.type === 'pointerup') el.focus();
          stop();
        },
      }),
    );
  }, [type, lo, hi, step, digits, speed]);

  return (
    // stopEvent : le clic ne doit pas atteindre le label du Field (showPicker)
    <span ref={ref} class={cls('FieldJoystick', !handle && 'FieldJoystick-hidden')} onClick={stopEvent}>
      {handle && (
        <svg viewBox="-8 -8 16 16" width="16" height="16">
          <circle r="7" fill="none" stroke="currentColor" stroke-width="1.5" />
          <circle ref={dot} r="2" fill="currentColor" class="FieldJoystick-dot" />
        </svg>
      )}
    </span>
  );
};
