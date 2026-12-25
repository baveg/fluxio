import { ChevronDownIcon, ChevronUpIcon } from 'lucide-preact';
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
import './FieldArrows.css';

/** Réglages d'un Field `int` / `float` (prop `number` du Field, `true` = valeurs par défaut). */
export interface NumberOptions {
  min?: number;
  max?: number;
  /** Pas d'un clic ou d'une touche ↑ / ↓. Défaut : 1 en `int`, 0.1 en `float`. */
  step?: number;
  /**
   * Arrondi de la valeur, en nombre de décimales (`round` de fluxio) ; négatif pour arrondir aux dizaines, centaines…
   * Garder un `step` au moins égal à l'arrondi (ex : `round: -1` avec `step: 10`), sinon un clic est arrondi à zéro.
   * Défaut : 0 en `int`, 2 en `float`.
   */
  round?: number;
  /** Affiche les flèches ▲▼. Défaut : `true`. */
  arrows?: boolean;
  /** Vitesse du glisser : à 10, la valeur double chaque seconde à 100 px du point d'appui. Défaut : 10. */
  speed?: number;
}

const DEAD_ZONE = 4; // px : en deçà, c'est un clic
const HOLD_DELAY = 400; // ms avant la répétition de l'appui long
const REPEAT_RATE = 8; // pas/s au début de la répétition, + autant chaque seconde
const WHEEL_STEP = 40; // px de molette par pas, au plus un pas par cran : le pavé tactile cumule ses petits défilements

interface Gesture {
  dir: number;
  /** Distance depuis le point d'appui, x et y cumulés : > 0 vers la droite ou le haut. */
  d: number;
  acc: number;
  mode: 'press' | 'repeat' | 'drag';
  t0: number;
  last: number;
  raf: number;
}

/**
 * Flèches ▲▼ d'un Field numérique. Elles modifient l'<input> voisin et émettent `input`, comme une saisie.
 * - clic : ± 1 pas ; appui long : répétition qui accélère ; ↑ / ↓ dans le champ ; molette sur les flèches : ± 1 pas
 *   par cran ;
 * - appui puis glisser vers le haut / la droite (ou le bas / la gauche) : la valeur est multipliée (ou divisée) tant
 *   qu'on tient, plus vite en s'éloignant du point d'appui.
 */
export const FieldArrows = ({ type, options }: { type: 'int' | 'float'; options: true | NumberOptions }) => {
  const {
    min: lo,
    max: hi,
    step = type === 'int' ? 1 : 0.1,
    round: digits = type === 'int' ? 0 : 2,
    arrows = true,
    speed = 10,
  } = options === true ? {} : options;
  const ref = useRef<HTMLSpanElement>(null);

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

    const stop = () => {
      if (g) cancelAnimationFrame(g.raf);
      g = undefined;
    };

    const tick = (now: number) => {
      if (!g) return;
      const dt = min(0.1, (now - g.last) / 1000);
      g.last = now;
      if (g.mode === 'press' && now - g.t0 > HOLD_DELAY) {
        g.mode = 'repeat';
        g.t0 = now;
        g.acc += g.dir * step;
      } else if (g.mode === 'repeat') {
        g.acc += g.dir * step * REPEAT_RATE * (1 + (now - g.t0) / 1000) * dt;
      } else if (g.mode === 'drag') {
        const d = (sign(g.d) * max(0, abs(g.d) - DEAD_ZONE)) / 100; // centaines de px
        // ×2^(speed/10) par seconde à 100 px, avec un plancher pour ne pas rester bloqué à 0
        g.acc += max(abs(g.acc), speed * step) * (2 ** ((speed / 10) * d * dt) - 1);
      }
      if (g.mode !== 'press') set((g.acc = clamp(g.acc, lo, hi)));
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
          if (e.type === 'wheel') {
            wheelZ = z;
            return;
          }
          const btn = (e.target as Element).closest('button');
          if (!btn) return false;
          stop();
          const now = performance.now();
          const dir = btn.getAttribute('aria-label') === '+' ? 1 : -1;
          const raf = requestAnimationFrame(tick);
          g = { dir, d: 0, acc: get(), mode: 'press', t0: now, last: now, raf };
        },
        move: ({ e, dx, dy, z, moved }) => {
          if (e.type === 'wheel') {
            // vers le haut : +, ignorée pendant un appui
            if (!g && abs(z - wheelZ) >= WHEEL_STEP) {
              set(get() + sign(wheelZ - z) * step);
              wheelZ = z;
            }
            return;
          }
          if (!g) return;
          g.d = dx - dy;
          if (moved) g.mode = 'drag';
        },
        end: ({ e, moved }) => {
          if (g?.mode === 'press' && !moved && e.type === 'pointerup') set(g.acc + g.dir * step);
          stop();
        },
      }),
    );
  }, [type, lo, hi, step, digits, speed]);

  return (
    // stopEvent : le clic ne doit pas atteindre le label du Field (showPicker)
    <span ref={ref} class={cls('FieldArrows', !arrows && 'FieldArrows-hidden')} onClick={stopEvent}>
      {arrows &&
        [1, -1].map((dir) => {
          const Icon = dir > 0 ? ChevronUpIcon : ChevronDownIcon;
          return (
            <button key={dir} type="button" tabIndex={-1} aria-label={dir > 0 ? '+' : '-'} class="FieldArrow">
              <Icon size={14} />
            </button>
          );
        })}
    </span>
  );
};
