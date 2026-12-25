import { ChevronDownIcon, ChevronUpIcon } from 'lucide-preact';
import { useEffect, useRef } from 'preact/hooks';
import { clamp } from '@fluxio/core/number/clamp';
import { round } from '@fluxio/core/number/round';
import { toFloat } from '@fluxio/core/cast/toNumber';
import { toStr } from '@fluxio/core/cast/toString';
import { stopEvent } from '@fluxio/core/html/stopEvent';
import { onEvent } from '@fluxio/core/html/onEvent';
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

/** Shift ×10, Alt ÷10. */
const modifier = (e: PointerEvent | KeyboardEvent) =>
  e.shiftKey ? 10
  : e.altKey ? 0.1
  : 1;

interface Gesture {
  id: number;
  dir: number;
  y0: number;
  y: number;
  acc: number;
  mode: 'press' | 'repeat' | 'drag';
  t0: number;
  last: number;
  mul: number;
  raf: number;
}

/**
 * Flèches ▲▼ d'un Field numérique. Elles modifient l'<input> voisin et émettent `input`, comme une saisie.
 * - clic : ± 1 pas ; appui long : répétition qui accélère ; ↑ / ↓ dans le champ ;
 * - appui puis glisser vertical : la valeur est multipliée (ou divisée) tant qu'on tient, plus vite en s'éloignant
 *   du point d'appui ;
 * - Shift ×10, Alt ÷10.
 */
export const FieldArrows = ({ type, options }: { type: 'int' | 'float'; options: true | NumberOptions }) => {
  const {
    min,
    max,
    step = type === 'int' ? 1 : 0.1,
    round: digits = type === 'int' ? 0 : 2,
    arrows = true,
    speed = 10,
  } = options === true ? {} : options;
  const ref = useRef<HTMLSpanElement>(null);
  const gesture = useRef<Gesture | null>(null);

  const input = () => ref.current?.parentElement?.querySelector('input');
  const get = () => toFloat(input()?.value) ?? clamp(0, min, max);
  const set = (value: number) => {
    const el = input();
    const next = toStr(clamp(round(value, digits), min, max));
    if (!el || el.value === next) return;
    el.value = next;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const delta = (mul: number) => (type === 'int' ? Math.max(1, Math.round(step * mul)) : step * mul);

  useEffect(() => {
    const el = input();
    if (!el) return;
    return onEvent(el, 'keydown', (e: KeyboardEvent) => {
      const dir =
        e.key === 'ArrowUp' ? 1
        : e.key === 'ArrowDown' ? -1
        : 0;
      if (!dir) return;
      stopEvent(e);
      set(get() + dir * delta(modifier(e)));
    });
  });

  const stop = () => {
    if (gesture.current) cancelAnimationFrame(gesture.current.raf);
    gesture.current = null;
  };
  useEffect(() => stop, []);

  const tick = (now: number) => {
    const g = gesture.current;
    if (!g) return;
    const dt = Math.min(0.1, (now - g.last) / 1000);
    g.last = now;
    if (g.mode === 'press' && now - g.t0 > HOLD_DELAY) {
      g.mode = 'repeat';
      g.t0 = now;
      g.acc += g.dir * delta(g.mul);
    } else if (g.mode === 'repeat') {
      g.acc += g.dir * delta(g.mul) * REPEAT_RATE * (1 + (now - g.t0) / 1000) * dt;
    } else if (g.mode === 'drag') {
      const dy = g.y0 - g.y;
      const d = (Math.sign(dy) * Math.max(0, Math.abs(dy) - DEAD_ZONE)) / 100; // centaines de px, > 0 vers le haut
      // ×2^(speed/10) par seconde à 100 px, avec un plancher pour ne pas rester bloqué à 0
      g.acc += Math.max(Math.abs(g.acc), speed * step) * (2 ** ((speed / 10) * d * g.mul * dt) - 1);
    }
    if (g.mode !== 'press') set((g.acc = clamp(g.acc, min, max)));
    g.raf = requestAnimationFrame(tick);
  };

  const onPointerDown = (dir: number) => (e: PointerEvent) => {
    if (e.button !== 0) return;
    stopEvent(e);
    stop();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const now = performance.now();
    const raf = requestAnimationFrame(tick);
    gesture.current = {
      id: e.pointerId,
      dir,
      y0: e.clientY,
      y: e.clientY,
      acc: get(),
      mode: 'press',
      t0: now,
      last: now,
      mul: modifier(e),
      raf,
    };
  };

  const onPointerMove = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.id) return;
    g.y = e.clientY;
    g.mul = modifier(e);
    if (Math.abs(g.y0 - g.y) > DEAD_ZONE) g.mode = 'drag';
  };

  const onPointerUp = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.id) return;
    if (g.mode === 'press') set(g.acc + g.dir * delta(g.mul));
    stop();
  };

  return (
    <span ref={ref} class={cls('FieldArrows', !arrows && 'FieldArrows-hidden')}>
      {arrows &&
        [1, -1].map((dir) => {
          const Icon = dir > 0 ? ChevronUpIcon : ChevronDownIcon;
          return (
            <button
              key={dir}
              type="button"
              tabIndex={-1}
              aria-label={dir > 0 ? '+' : '-'}
              class="FieldArrow"
              onPointerDown={onPointerDown(dir)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={stop}
              onLostPointerCapture={stop}
              onMouseDown={stopEvent}
              onClick={stopEvent}
            >
              <Icon size={14} />
            </button>
          );
        })}
    </span>
  );
};
