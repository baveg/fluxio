import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as h from '.';
import { getElBounds } from './getElBounds';

///// DOM MINIMAL /////
// Vitest tourne sous Node et aucun DOM (jsdom, happy-dom) n'est installé : ces classes ne couvrent que ce que
// les helpers utilisent. Pas de propagation d'événements ni de vrai parseur HTML.

class FakeElement extends EventTarget {
  children: FakeElement[] = [];
  parentElement: FakeElement | null = null;
  style: Record<string, any> = {};
  dataset: Record<string, string> = {};
  className = '';
  textContent = '';
  id = '';
  rect = { left: 0, bottom: 0, width: 0, height: 0 };
  scrollTop = 0;
  scrollLeft = 0;
  scrollHeight = 0;
  clientHeight = 0;
  clientWidth = 0;
  setPointerCapture = vi.fn();
  click = vi.fn();
  [key: string]: any;
  private attrs = new Map<string, string>();

  constructor(public tagName = 'div') {
    super();
  }

  get classList() {
    const update = (fn: (names: Set<string>) => void) => {
      const names = new Set(this.className.split(' ').filter(Boolean));
      fn(names);
      this.className = [...names].join(' ');
    };
    return {
      add: (n: string) => update((names) => names.add(n)),
      remove: (n: string) => update((names) => names.delete(n)),
    };
  }

  get attributes() {
    return [...this.attrs].map(([name, value]) => ({ name, value }));
  }
  getAttributeNames = () => [...this.attrs.keys()];
  getAttribute = (n: string) => this.attrs.get(n) ?? null;
  setAttribute = (n: string, v: any) => {
    this.attrs.set(n, String(v));
    if (n === 'style') {
      this.style = {};
      for (const [, k, val] of String(v).matchAll(/([\w-]+):\s*([^;]+)/g)) this.style[k!] = val;
    }
  };
  removeAttribute = (n: string) => void this.attrs.delete(n);

  /** Ne reconnaît que des éléments frères sans imbrication : `<b>x</b><i>y</i>`. */
  set innerHTML(html: string) {
    this.children = [...html.matchAll(/<(\w+)>(.*?)<\/\1>/g)].map(([, tag, text]) =>
      Object.assign(new FakeElement(tag), { textContent: text, parentElement: this }),
    );
  }

  appendChild(el: FakeElement) {
    el.remove();
    el.parentElement = this;
    this.children.push(el);
    return el;
  }
  removeChild(el: FakeElement) {
    this.children = this.children.filter((c) => c !== el);
    el.parentElement = null;
  }
  remove() {
    this.parentElement?.removeChild(this);
  }
  contains(el: FakeElement): boolean {
    return el === this || this.children.some((c) => c.contains(el));
  }
  getBoundingClientRect = () => this.rect;
}

class FakeDocument extends EventTarget {
  documentElement = new FakeElement('html');
  head = new FakeElement('head');
  body = new FakeElement('body');
  title = '';
  cookie = '';
  constructor() {
    super();
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
  }
  private find(test: (el: FakeElement) => boolean) {
    const walk = (el: FakeElement): FakeElement[] => [...(test(el) ? [el] : []), ...el.children.flatMap(walk)];
    return walk(this.documentElement);
  }
  createElement = (tag: string) => new FakeElement(tag);
  getElementById = (id: string) => this.find((el) => el.id === id)[0] ?? null;
  getElementsByTagName = (tag: string) => this.find((el) => el.tagName === tag);
}

let doc: FakeDocument;
const newEl = (tag = 'div') => new FakeElement(tag) as any;

/** Événement avec des propriétés libres (clientX, target…). */
const event = (type: string, props: Record<string, any> = {}): any => {
  const e = new Event(type, { cancelable: true });
  for (const k in props) Object.defineProperty(e, k, { value: props[k] });
  return e;
};

/** Contenu de toutes les balises <style> posées par setCss. */
const cssText = () =>
  doc.head.children
    .filter((el) => el.tagName === 'style')
    .map((el) => el.textContent)
    .join('\n');

beforeEach(() => {
  vi.useFakeTimers();
  doc = new FakeDocument();
  vi.stubGlobal('document', doc);
  vi.stubGlobal('HTMLElement', FakeElement);
});
afterEach(() => {
  vi.useRealTimers();
});

///// TESTS /////

describe('éléments', () => {
  it('createEl et htmlToEl', () => {
    expect(h.createEl('span').tagName).toBe('span');
    expect(h.htmlToEl('<b>x</b><i>y</i>')).toMatchObject({ tagName: 'b', textContent: 'x' });
  });

  it('attributs', () => {
    const el = newEl();
    h.setAttributes(el, { a: 1, b: 'x' });
    expect(h.getAttributes(el)).toEqual({ a: '1', b: 'x' });
    h.replaceAttributes(el, { c: 'y' });
    expect(h.getAttributes(el)).toEqual({ c: 'y' });
    h.resetAttributes(el);
    expect(h.getAttributes(el)).toEqual({});
  });

  it('cls assemble les classes', () => {
    expect(h.cls('a', null, false, { class: 'b' }, { className: 'c' }, 5, 'd')).toBe('a b c d');
  });

  it('getCls, setCls, resetCls, replaceCls', () => {
    const el = newEl();
    h.setCls(el, 'a b');
    expect(h.getCls(el)).toEqual({ a: true, b: true });
    h.setCls(el, { a: false, c: true });
    expect(el.className).toBe('b c');
    h.replaceCls(el, { d: 1 });
    expect(el.className).toBe('d');
    h.resetCls(el);
    expect(el.className).toBe('');
    expect(h.getCls(null)).toEqual({});
    expect(() => h.replaceCls(null, 'a')).not.toThrow();
  });

  it('getStyle, setStyle, replaceStyle, resetStyle', () => {
    const el = newEl();
    h.setStyle(el, { color: 'red' });
    h.setStyle(el, { width: '1px' });
    expect(h.getStyle(el)).toEqual({ color: 'red', width: '1px' });
    h.replaceStyle(el, { height: '2px' });
    expect(h.getStyle(el)).toEqual({ height: '2px' });
    h.replaceStyle(el, 'color: blue');
    expect(h.getStyle(el)).toEqual({ color: 'blue' });
    h.resetStyle(el);
    expect(h.getStyle(el)).toEqual({});
  });

  it('setEl crée, configure et retrouve un élément par id', () => {
    const child = newEl('i');
    const el = h.setEl('div', {
      id: 'x',
      cls: 'a',
      style: { color: 'red' },
      attributes: { role: 'main' } as any,
      children: [child],
      title: 'titre',
      parent: 'body',
    }) as any;
    expect(el).toMatchObject({ id: 'x', className: 'a', style: { color: 'red' }, title: 'titre' });
    expect(el.getAttribute('role')).toBe('main');
    expect(el.children).toEqual([child]);
    expect(el.parentElement).toBe(doc.body);
    expect(h.setEl('div', { id: 'x' })).toBe(el);
    h.setEl(el, { reset: true, ctn: '<b>t</b>' });
    expect(h.getAttributes(el)).toEqual({});
    expect(el.children[0].tagName).toBe('b');
  });

  it('getElBounds renvoie [left, bottom, width, height]', () => {
    const el = newEl();
    el.rect = { left: 1, bottom: 2, width: 3, height: 4 };
    expect(getElBounds(el)).toEqual([1, 2, 3, 4]);
    expect(getElBounds(null)).toBeUndefined();
  });

  it('getDatasetValue remonte les parents', () => {
    const parent = newEl();
    const child = newEl();
    parent.dataset.id = '5';
    parent.appendChild(child);
    expect(h.getDatasetValue(child, 'id')).toBe('5');
    expect(h.getDatasetValue({ currentTarget: child } as any, 'id')).toBe('5');
    expect(h.getDatasetValue(child, 'absent')).toBeNull();
    expect(h.getDatasetValue(null, 'id')).toBeNull();
  });
});

describe('événements', () => {
  it('onEvent et onHtmlEvent écoutent jusqu’au désabonnement', () => {
    const el = newEl();
    const fn = vi.fn();
    const off = h.onEvent(el, 'ping', fn);
    el.dispatchEvent(event('ping'));
    off();
    el.dispatchEvent(event('ping'));
    expect(fn).toHaveBeenCalledTimes(1);
    expect(h.onHtmlEvent).toBe(h.onEvent);
  });

  it('onEvent sans cible écoute body', () => {
    const fn = vi.fn();
    h.onEvent(0, 'ping', fn);
    doc.body.dispatchEvent(event('ping'));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('onEventOnce', () => {
    const el = newEl();
    const fn = vi.fn();
    h.onEventOnce(el, 'ping', fn);
    el.dispatchEvent(event('ping'));
    el.dispatchEvent(event('ping'));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('onViewportClick, onResize et onScroll écoutent body', () => {
    const cases = [
      [h.onViewportClick, ['mousedown', 'touchstart']],
      [h.onResize, ['resize']],
      [h.onScroll, ['scroll']],
    ] as const;
    for (const [on, types] of cases) {
      const fn = vi.fn();
      const off = on(fn);
      for (const type of types) doc.body.dispatchEvent(event(type));
      off();
      for (const type of types) doc.body.dispatchEvent(event(type));
      expect(fn).toHaveBeenCalledTimes(types.length);
    }
  });

  it('onClickOutside ignore les clics intérieurs', () => {
    const el = newEl();
    const inside = el.appendChild(newEl());
    const fn = vi.fn();
    h.onClickOutside(el, fn);
    doc.body.dispatchEvent(event('mousedown', { target: inside }));
    expect(fn).not.toHaveBeenCalled();
    doc.body.dispatchEvent(event('mousedown', { target: newEl() }));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('onElMove signale un changement de position ou de taille', () => {
    const el = newEl();
    const fn = vi.fn();
    const off = h.onElMove(el, fn, 100);
    vi.advanceTimersByTime(400);
    expect(fn).not.toHaveBeenCalled();
    el.rect = { left: 5, bottom: 0, width: 0, height: 0 };
    vi.advanceTimersByTime(400);
    expect(fn.mock.calls).toEqual([[[5, 0, 0, 0]]]);
    off();
    el.rect = { left: 6, bottom: 0, width: 0, height: 0 };
    vi.advanceTimersByTime(400);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(() => h.onElMove(null, fn)()).not.toThrow();
  });

  it('stopEvent', () => {
    const e = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    h.stopEvent(e);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(e.stopPropagation).toHaveBeenCalled();
    expect(() => h.stopEvent(null)).not.toThrow();
  });

  it('getEventXY lit la souris ou le premier doigt', () => {
    expect(h.getEventXY({ clientX: 1, clientY: 2 })).toEqual([1, 2]);
    expect(h.getEventXY({ touches: [{ clientX: 3, clientY: 4 }] })).toEqual([3, 4]);
    expect(h.getEventXY({ touches: [], changedTouches: [{ clientX: 5, clientY: 6 }] })).toEqual([5, 6]);
    expect(h.getEventXY(null)).toBeUndefined();
    expect(h.getEventXY({})).toBeUndefined();
  });

  it('getTargetEl et getInputValue', () => {
    const input = Object.assign(newEl('input'), { type: 'text', value: 'v' });
    expect(h.getTargetEl(input)).toBe(input);
    expect(h.getTargetEl({ currentTarget: input } as any)).toBe(input);
    expect(h.getTargetEl({ target: input } as any)).toBe(input);
    expect(h.getTargetEl({ target: 5 } as any)).toBeUndefined();
    expect(h.getInputValue(input)).toBe('v');
    const box = (props: any) => h.getInputValue(Object.assign(newEl('input'), { type: 'checkbox', ...props }));
    expect([box({ checked: true }), box({ checked: false }), box({ indeterminate: true })]).toEqual([
      'true',
      'false',
      '',
    ]);
  });
});

describe('onDragEvent', () => {
  const setup = (handlers: h.DragHandlers = {}) => {
    const el = newEl();
    const calls: any[] = [];
    const add = (name: string) => (d: h.DragInfo) => void calls.push([name, d.dx, d.dy, d.dz, d.moved]);
    const off = h.onDragEvent(el, { start: add('start'), move: add('move'), end: add('end'), ...handlers });
    const pointer = (type: string, x: number, y: number, props = {}) => {
      const e = event(type, { clientX: x, clientY: y, pointerId: 1, button: 0, ...props });
      el.dispatchEvent(e);
      return e;
    };
    const wheel = (deltaY: number, deltaMode = 0) => {
      const e = event('wheel', { clientX: 0, clientY: 0, deltaY, deltaMode });
      el.dispatchEvent(e);
      return e;
    };
    return { el, calls, off, pointer, wheel };
  };

  it('glisser : start, move, end', () => {
    const { el, calls, off, pointer } = setup({ threshold: 5 });
    expect(el.style.touchAction).toBe('none');
    pointer('pointermove', 0, 0);
    pointer('pointerdown', 10, 10);
    pointer('pointermove', 12, 10);
    pointer('pointermove', 99, 99, { pointerId: 2 });
    pointer('pointermove', 20, 15);
    pointer('pointerup', 20, 15);
    pointer('pointermove', 30, 30);
    expect(calls).toEqual([
      ['start', 0, 0, 0, false],
      ['move', 2, 0, 0, false],
      ['move', 10, 5, 0, true],
      ['end', 10, 5, 0, true],
    ]);
    expect(el.setPointerCapture).toHaveBeenCalledWith(1);
    off();
    pointer('pointerdown', 0, 0);
    expect(calls).toHaveLength(4);
    expect(el.style.touchAction).toBeUndefined();
  });

  it('ignore les autres boutons et un start refusé', () => {
    const { calls, pointer } = setup();
    pointer('pointerdown', 0, 0, { button: 2 });
    expect(calls).toEqual([]);
    const refused = setup({ start: () => false });
    refused.pointer('pointerdown', 0, 0);
    refused.pointer('pointermove', 1, 1);
    expect(refused.wheel(1).defaultPrevented).toBe(false);
    expect(refused.calls).toEqual([]);
  });

  it('molette : cumule, convertit les lignes en pixels et termine après une pause', () => {
    const { calls, wheel } = setup();
    expect(wheel(10).defaultPrevented).toBe(true);
    wheel(1, 1);
    vi.advanceTimersByTime(200);
    expect(calls).toEqual([
      ['start', 0, 0, 0, false],
      ['move', 0, 0, 10, true],
      ['move', 0, 0, 26, true],
      ['end', 0, 0, 26, true],
    ]);
  });

  it('sans élément : désabonnement neutre', () => {
    expect(() => h.onDragEvent(null, {})()).not.toThrow();
  });
});

describe('css', () => {
  // [propriété, valeur, style attendu]
  const cases: [keyof typeof h.cssFunMap, any, any][] = [
    ['x', 1, { left: '1px' }],
    ['y', 1, { top: '1px' }],
    ['xy', 1, { left: '1px', top: '1px' }],
    ['t', 1, { top: '1px' }],
    ['r', 1, { right: '1px' }],
    ['b', 1, { bottom: '1px' }],
    ['l', '5%', { left: '5%' }],
    ['inset', 0, { top: '0px', right: '0px', bottom: '0px', left: '0px' }],
    ['w', 1, { width: '1px' }],
    ['h', 1, { height: '1px' }],
    ['wh', 1, { width: '1px', height: '1px' }],
    ['wMax', 1, { maxWidth: '1px' }],
    ['hMax', 1, { maxHeight: '1px' }],
    ['whMax', 1, { maxWidth: '1px', maxHeight: '1px' }],
    ['wMin', 1, { minWidth: '1px' }],
    ['hMin', 1, { minHeight: '1px' }],
    ['whMin', 1, { minWidth: '1px', minHeight: '1px' }],
    ['fontSize', 2, { fontSize: '2rem' }],
    ['m', [1, '2em'], { margin: '1px 2em' }],
    ['mt', 1, { marginTop: '1px' }],
    ['mr', 1, { marginRight: '1px' }],
    ['mb', 1, { marginBottom: '1px' }],
    ['ml', 1, { marginLeft: '1px' }],
    ['mx', 1, { marginLeft: '1px', marginRight: '1px' }],
    ['my', 1, { marginTop: '1px', marginBottom: '1px' }],
    ['p', 1, { padding: '1px' }],
    ['pt', 1, { paddingTop: '1px' }],
    ['pr', 1, { paddingRight: '1px' }],
    ['pb', 1, { paddingBottom: '1px' }],
    ['pl', 1, { paddingLeft: '1px' }],
    ['px', 1, { paddingLeft: '1px', paddingRight: '1px' }],
    ['py', 1, { paddingTop: '1px', paddingBottom: '1px' }],
    ['elevation', 0, { boxShadow: 'none' }],
    ['rounded', 1, { borderRadius: '1px' }],
    ['bold', 1, { fontWeight: 'bold' }],
    ['bg', 'primary', { backgroundColor: '#123456' }],
    ['fg', 'red', { color: 'red' }],
    ['border', 2, { border: '2px solid black' }],
    ['bl', 'primary', { borderLeft: '1px solid #123456' }],
    ['br', '3px dashed red', { borderRight: '3px dashed red' }],
    ['bt', 1, { borderTop: '1px solid black' }],
    ['bb', 1, { borderBottom: '1px solid black' }],
    ['bx', 1, { borderLeft: '1px solid black', borderRight: '1px solid black' }],
    ['by', 1, { borderTop: '1px solid black', borderBottom: '1px solid black' }],
    ['borderColor', 'primary', { borderColor: '#123456' }],
    ['bgUrl', 'a.png', { backgroundImage: 'url("a.png")' }],
    ['bgMode', 'fill', { backgroundRepeat: 'no-repeat', backgroundPosition: 'center', backgroundSize: '100% 100%' }],
    ['itemFit', 'contain', { maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }],
    ['anim', 'spin 1s', { animation: 'spin 1s' }],
    ['transition', true, { transition: 'all 0.3s ease' }],
    ['transform', 'none', { transform: 'none' }],
    ['rotate', '5deg', { transform: 'rotate(5deg)' }],
    ['scale', 2, { transform: 'scale(2)' }],
    ['scaleX', 2, { transform: 'scaleX(2)' }],
    ['scaleY', 2, { transform: 'scaleY(2)' }],
    ['translate', '1px', { transform: 'translate(1px)' }],
    ['translateX', '1px', { transform: 'translateX(1px)' }],
    ['translateY', '1px', { transform: 'translateY(1px)' }],
    ['row', 1, { display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }],
    [
      'rowWrap',
      1,
      {
        display: 'flex',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'stretch',
        justifyContent: 'space-around',
        alignContent: 'space-around',
      },
    ],
    [
      'col',
      ['end', 'around'],
      { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-around' },
    ],
    [
      'center',
      'row',
      { display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', textAlign: 'center' },
    ],
    ['alignItems', 1, { alignItems: 'center' }],
    ['justifyContent', 'start', { justifyContent: 'flex-start' }],
    ['alignContent', 1, { alignContent: 'center' }],
    ['alignSelf', 'end', { alignSelf: 'flex-end' }],
  ];

  beforeEach(() => h.setCssColors({ primary: '#123456' }));

  it('setCssColors et getCssColors', () => {
    expect(h.getCssColors()).toEqual({ primary: '#123456' });
  });

  it.each(cases)('cssFunMap.%s', (prop: string, value: any, expected: any) => {
    expect(h.computeStyle({ [prop]: value })).toEqual(expected);
  });

  it('tous les raccourcis de cssFunMap sont testés', () => {
    expect(cases.map(([prop]) => prop).sort()).toEqual(Object.keys(h.cssFunMap).sort());
  });

  it('computeStyle garde les propriétés inconnues et cumule les transformations', () => {
    expect(h.computeStyle({ opacity: 1, rotate: '5deg', scale: 2 })).toEqual({
      opacity: 1,
      transform: 'rotate(5deg) scale(2)',
    });
    expect(h.computeStyle()).toEqual({});
    expect(h.computeStyle({ elevation: 2 }).boxShadow).toContain('0px 1px 4px');
  });

  it('computeStyles préfixe les sélecteurs et génère les keyframes', () => {
    const styles = h.computeStyles('.a', {
      '': { w: 1 },
      ':hover,&-on': { h: 1 },
      '-spin': {
        anim: {
          name: 'spin',
          duration: 2,
          count: 'infinite',
          keyframes: { from: { rotate: 0 }, 100: { opacity: 1 } },
        } as any,
      },
    });
    expect(styles['.a']).toEqual({ width: '1px' });
    expect(styles['.a:hover,.a-on']).toEqual({ height: '1px' });
    expect(styles['.a-spin']).toEqual({
      animationName: 'spin',
      animationDuration: '2s',
      animationIterationCount: 'infinite',
    });
    expect(styles['@keyframes spin']).toContain('from { transform: rotate(0deg)');
    expect(styles['@keyframes spin']).toContain('100% { opacity: 1; }');
  });

  it('getCssProp, styleToCss, stylesToCss', () => {
    expect(h.getCssProp('fontSize')).toBe('font-size');
    expect(h.styleToCss({ fontSize: '1px', color: 'red' })).toBe('font-size:1px;\ncolor:red;');
    expect(h.styleToCss('color:red')).toBe('color:red');
    expect(h.stylesToCss({ '.a': { color: 'red' }, '.b': {} })).toBe('.a { color:red; }');
  });

  it('setCss pose, remplace et retire une feuille de style', () => {
    expect(h.setCss('T1', { '': { w: 1 } })).toBe('T1');
    expect(cssText()).toContain('.T1 { width:1px; }');
    h.setCss('T1', ['.y{}', '.z{}']);
    expect(cssText()).not.toContain('.T1 {');
    expect(cssText()).toContain('.y{}\n.z{}');
    h.setCss('T1', '.x{}');
    expect(cssText()).toContain('.x{}');
    h.setCss('T1', null);
    expect(cssText()).not.toContain('.x{}');
  });

  it('refreshCss recalcule les couleurs', () => {
    h.setCss('T2', { '': { bg: 'primary' } });
    h.getCssColors().primary = 'blue';
    h.refreshCss();
    expect(cssText()).toContain('.T2 { background-color:blue; }');
  });

  it('Css pose la feuille au premier appel et compose les classes', () => {
    const c = h.Css('Btn', { '': { w: 1 } });
    expect(cssText()).not.toContain('.Btn');
    expect(c('', '-on', false, { class: 'x' })).toEqual({ class: 'Btn Btn-on x' });
    expect(cssText()).toContain('.Btn { width:1px; }');
  });

  it('clsx', () => {
    expect(h.clsx('a', null, ['b', false, ['c']])).toBe('a b c');
    expect(h.clsx(null, [])).toBeUndefined();
  });
});

describe('page', () => {
  it('addCssFile et addJsFile n’ajoutent un fichier qu’une fois', () => {
    const css = h.addCssFile('a.css');
    expect(h.addCssFile('a.css')).toBe(css);
    const js = h.addJsFile('a.js');
    expect(h.addJsFile('a.js')).toBe(js);
    expect(doc.head.children).toEqual([css, js]);
    expect(css).toMatchObject({ rel: 'stylesheet', href: 'a.css' });
    expect(js).toMatchObject({ async: true, src: 'a.js' });
  });

  it('addJsFileAsync et waitScriptLoaded attendent le chargement', async () => {
    const p = h.addJsFileAsync('b.js');
    const el = h.addJsFile('b.js');
    el.dispatchEvent(event('load'));
    expect(await p).toBe(el);

    const complete = Object.assign(newEl('script'), { readyState: 'complete' });
    expect(await h.waitScriptLoaded(complete)).toBe(complete);

    const failed = newEl('script');
    const e = event('error');
    const failure = h.waitScriptLoaded(failed).catch((err) => err);
    failed.dispatchEvent(e);
    expect(await failure).toBe(e);

    const slow = h.waitScriptLoaded(Object.assign(newEl('script'), { src: 'c.js' })).catch((err) => err);
    await vi.advanceTimersByTimeAsync(60000);
    expect((await slow).message).toBe('c.js timeout');
  });

  it('setSiteTitle', () => {
    const title = doc.head.appendChild(newEl('title'));
    h.setSiteTitle('Accueil');
    expect(doc.title).toBe('Accueil');
    expect(title.innerText).toBe('Accueil');
  });

  it('startDownload clique sur un lien temporaire', () => {
    const link = newEl('a');
    doc.createElement = () => link;
    h.startDownload('a.pdf', 'b.pdf');
    expect(link).toMatchObject({ href: 'a.pdf', download: 'b.pdf' });
    expect(link.click).toHaveBeenCalledTimes(1);
    expect(doc.body.children).toEqual([]);
    h.startDownload();
    expect(link.click).toHaveBeenCalledTimes(1);
  });

  it('addOverlay et removeOverlay', async () => {
    const el = h.addOverlay();
    expect(el.className).toBe('Overlay Overlay-adding');
    vi.advanceTimersByTime(10);
    expect(el.className).toBe('Overlay');
    expect(doc.body.children).toEqual([el]);
    const p = h.removeOverlay(el);
    expect(el.className).toBe('Overlay Overlay-removed');
    await vi.advanceTimersByTimeAsync(300);
    await p;
    expect(doc.body.children).toEqual([]);
  });

  it('autoScrollEnd suit le bas, sauf défilement récent de l’utilisateur', () => {
    const el = Object.assign(newEl(), { scrollHeight: 200, clientHeight: 100 });
    const off = h.autoScrollEnd(el)!;
    vi.advanceTimersByTime(200);
    expect(el.scrollTop).toBe(100);
    vi.advanceTimersByTime(200);
    el.scrollTop = 20;
    el.dispatchEvent(event('scroll'));
    vi.advanceTimersByTime(4000);
    expect(el.scrollTop).toBe(20);
    vi.advanceTimersByTime(2000);
    expect(el.scrollTop).toBe(100);
    off();
    el.scrollTop = 0;
    vi.advanceTimersByTime(6000);
    expect(el.scrollTop).toBe(0);
    expect(h.autoScrollEnd(null)).toBeUndefined();
  });

  it('auto-masquage : affiche à l’interaction, masque après 10 s', () => {
    h.addAutoHideListener();
    expect(cssText()).toContain('opacity:0;');
    doc.dispatchEvent(event('click'));
    expect(cssText()).toContain('opacity:1;');
    vi.advanceTimersByTime(10000);
    expect(cssText()).toContain('opacity:0;');
    h.showAutoHideElements();
    expect(cssText()).toContain('opacity:1;');
    h.hideAutoHideElements();
    expect(cssText()).toContain('opacity:0;');
    h.removeAutoHideListener();
    expect(cssText()).not.toContain('.autoHide');
    doc.dispatchEvent(event('click'));
    expect(cssText()).not.toContain('.autoHide');
  });

  it('addResponsiveListener met à jour responsive$ selon la largeur', () => {
    let resize = () => {};
    vi.stubGlobal('addEventListener', (_type: string, cb: () => void) => {
      resize = cb;
    });
    expect(h.responsive$.get()).toBe('md');
    h.addResponsiveListener();
    const sizes = [500, 600, 800, 1000, 1300].map((w) => {
      doc.documentElement.clientWidth = w;
      resize();
      return h.responsive$.get();
    });
    expect(sizes).toEqual(['xs', 'sm', 'md', 'lg', 'xl']);
    expect(cssText()).toContain('font-size:');
  });
});

describe('navigateur', () => {
  it('clearBrowser vide les stockages, les cookies et IndexedDB', async () => {
    const localStorage = { clear: vi.fn() };
    const sessionStorage = { clear: vi.fn() };
    const indexedDB = { databases: async () => [{ name: 'db1' }], deleteDatabase: vi.fn() };
    vi.stubGlobal('localStorage', localStorage);
    vi.stubGlobal('sessionStorage', sessionStorage);
    vi.stubGlobal('indexedDB', indexedDB);
    doc.cookie = 'a=1';
    h.clearBrowser();
    await vi.advanceTimersByTimeAsync(0);
    expect(localStorage.clear).toHaveBeenCalled();
    expect(sessionStorage.clear).toHaveBeenCalled();
    expect(doc.cookie).toContain('a=; expires=Thu, 01 Jan 1970');
    expect(indexedDB.deleteDatabase).toHaveBeenCalledWith('db1');
  });

  it('reloadBrowser', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    h.reloadBrowser();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('clipboardCopy et clipboardPaste', async () => {
    let text = '';
    const clipboard = {
      writeText: async (v: string) => void (text = v),
      readText: async () => text,
    };
    vi.stubGlobal('navigator', { clipboard });
    await h.clipboardCopy({ a: 1 });
    expect(text).toBe('{"a":1}');
    expect(await h.clipboardPaste()).toEqual({ a: 1 });
    text = 'texte brut';
    expect(await h.clipboardPaste()).toBe('texte brut');
    // Lecture refusée : repli sur la dernière copie
    clipboard.readText = () => Promise.reject(new Error('refusé'));
    expect(await h.clipboardPaste()).toEqual({ a: 1 });
  });
});
