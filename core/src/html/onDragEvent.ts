import { combineOffs } from '../async/combineOffs';
import { onEvent } from './onEvent';

export interface DragInfo {
  /** Dernier événement : pointerdown / pointermove / pointerup / pointercancel / lostpointercapture, ou wheel. */
  e: PointerEvent | WheelEvent;
  /** Position actuelle (clientX / clientY). */
  x: number;
  y: number;
  /** Point d'appui. */
  x0: number;
  y0: number;
  /** Déplacement depuis le point d'appui. */
  dx: number;
  dy: number;
  /** Molette : cumul des deltaY (px, > 0 vers le bas) depuis l'abonnement. */
  z: number;
  /** Valeur de `z` au début du geste. */
  z0: number;
  /** Molette depuis le début du geste. */
  dz: number;
  /** Vrai dès que le déplacement (molette comprise) a dépassé `threshold` : ce n'est pas un clic. */
  moved: boolean;
}

export interface DragHandlers {
  /** Distance (px) avant que `moved` passe à vrai. Défaut : 0. */
  threshold?: number;
  /**
   * Début d'un geste : appui du bouton gauche (doigt, stylet), ou premier cran de molette hors glisser.
   * Renvoyer `false` ignore le geste (pour la molette, la page défile alors normalement).
   */
  start?: (d: DragInfo) => void | boolean;
  /** Déplacement du pointeur ou cran de molette (aussi pendant un glisser). */
  move?: (d: DragInfo) => void;
  /**
   * Relâchement, annulation, ou fin de molette (`WHEEL_IDLE` ms sans cran) : voir `d.e.type`.
   * Avec `d.moved` à faux, c'est un clic.
   */
  end?: (d: DragInfo) => void;
}

/** Délai (ms) sans molette qui termine un geste molette. */
const WHEEL_IDLE = 200;

/**
 * Glisser à la souris, au doigt ou au stylet sur `el`, et molette : pointer events avec capture, un pointeur à la
 * fois, `touch-action: none` pour que le tactile ne fasse pas défiler la page. Renvoie la fonction de désabonnement.
 */
export const onDragEvent = (el: HTMLElement | null | undefined, handlers: DragHandlers): (() => void) => {
  if (!el) return () => {};
  let drag: DragInfo | undefined;
  let pointerId: number | undefined; // pointeur du glisser en cours ; undefined pendant un geste molette
  let z = 0;
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;

  const start = (e: PointerEvent | WheelEvent) => {
    const { clientX: x, clientY: y } = e;
    const d: DragInfo = { e, x, y, x0: x, y0: y, dx: 0, dy: 0, z, z0: z, dz: 0, moved: false };
    if (handlers.start?.(d) === false) return false;
    drag = d;
    return true;
  };

  const update = (d: DragInfo, e: PointerEvent | WheelEvent) => {
    d.e = e;
    d.x = e.clientX;
    d.y = e.clientY;
    d.dx = d.x - d.x0;
    d.dy = d.y - d.y0;
    d.z = z;
    d.dz = z - d.z0;
    if (Math.hypot(d.dx, d.dy, d.dz) > (handlers.threshold || 0)) d.moved = true;
    return d;
  };

  const end = (e: PointerEvent | WheelEvent) => {
    const d = drag;
    if (!d) return;
    drag = pointerId = undefined;
    clearTimeout(wheelTimer);
    handlers.end?.(update(d, e));
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    if (drag && pointerId === undefined) end(e); // un appui termine le geste molette en cours
    if (drag || !start(e)) return;
    e.preventDefault(); // pas de sélection de texte ni d'événements souris de compatibilité
    el.setPointerCapture((pointerId = e.pointerId));
  };

  const onMove = (e: PointerEvent) => {
    if (drag && e.pointerId === pointerId) handlers.move?.(update(drag, e));
  };

  const onUp = (e: PointerEvent) => {
    if (drag && e.pointerId === pointerId) end(e);
  };

  const onWheel = (e: WheelEvent) => {
    if (!drag && !start(e)) return;
    e.preventDefault();
    z +=
      e.deltaY *
      (e.deltaMode === 1 ? 16
      : e.deltaMode === 2 ? 800
      : 1); // lignes / pages → px
    handlers.move?.(update(drag!, e));
    if (pointerId !== undefined) return;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => end(e), WHEEL_IDLE);
  };

  const touchAction = el.style.touchAction;
  el.style.touchAction = 'none';

  return combineOffs(
    onEvent(el, 'pointerdown', onDown),
    onEvent(el, 'pointermove', onMove),
    onEvent(el, 'pointerup', onUp),
    onEvent(el, 'pointercancel', onUp),
    onEvent(el, 'lostpointercapture', onUp),
    onEvent(el, 'wheel', onWheel, { passive: false }),
    () => {
      clearTimeout(wheelTimer);
      el.style.touchAction = touchAction;
    },
  );
};
