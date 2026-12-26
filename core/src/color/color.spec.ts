import { describe, expect, it, vi } from 'vitest';
import * as c from '.';

const RED = '#ff0000';

describe('color', () => {
  it('stringToColor lit hexadécimal, rgb() et hsl()', () => {
    const red = { r: 255, g: 0, b: 0, a: 1 };
    expect(c.stringToColor('#ff0000')).toEqual(red);
    expect(c.stringToColor('#f00')).toEqual(red);
    expect(c.stringToColor('#ff000000')).toEqual({ ...red, a: 0 });
    expect(c.stringToColor('#f000')).toEqual({ ...red, a: 0 });
    expect(c.stringToColor('rgb(255, 0, 0)')).toEqual(red);
    expect(c.stringToColor('rgba(255, 0, 0, 0.5)')).toEqual({ ...red, a: 0.5 });
    expect(c.stringToColor('hsl(120, 100%, 50%)')).toEqual({ h: 120, s: 100, l: 50, a: 1 });
    expect(c.stringToColor('hsla(120, 100%, 50%, 0.3)')).toEqual({ h: 120, s: 100, l: 50, a: 0.3 });
    expect(() => c.stringToColor('blanc')).toThrow('no string color');
  });

  it('rgbColor borne et arrondit', () => {
    expect(c.rgbColor(300, -5, 12.6, 0.456)).toEqual({ r: 255, g: 0, b: 13, a: 0.46 });
    expect(c.rgbColor(1, 2, 3).a).toBe(1);
  });

  it('hslToRgb', () => {
    expect(c.hslToRgb({ h: 120, s: 100, l: 50, a: 1 })).toEqual({ r: 0, g: 255, b: 0, a: 1 });
    expect(c.hslToRgb({ h: 0, s: 0, l: 100, a: 0.5 })).toEqual({ r: 255, g: 255, b: 255, a: 0.5 });
  });

  it('toRgb accepte tous les formats', () => {
    const red = { r: 255, g: 0, b: 0, a: 1 };
    expect(c.toRgb(RED)).toEqual(red);
    expect(c.toRgb([255, 0, 0])).toEqual(red);
    expect(c.toRgb([255, 0, 0, 0.5])).toEqual({ ...red, a: 0.5 });
    expect(c.toRgb({ r: 255, g: 0, b: 0 })).toEqual(red);
    expect(c.toRgb({ h: 0, s: 100, l: 50 })).toEqual(red);
    expect(c.toRgb(10)).toEqual({ r: 10, g: 10, b: 10, a: 1 });
    expect(() => c.toRgb({ x: 1 })).toThrow('toRgb object');
  });

  it('toRgb se replie sur le rouge pour une valeur inconnue', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(c.toRgb(undefined)).toEqual({ r: 255, g: 0, b: 0, a: 1 });
  });

  it('toHsl', () => {
    expect(c.toHsl(RED)).toEqual({ h: 0, s: 100, l: 50, a: 1 });
    expect(c.toHsl('#00ff00').h).toBe(120);
    expect(c.toHsl('#0000ff').h).toBe(240);
    expect(c.toHsl('#ffffff')).toEqual({ h: 0, s: 0, l: 100, a: 1 });
  });

  it('formats texte', () => {
    const half = [255, 0, 0, 0.5];
    expect(c.toColor(RED)).toBe('#ff0000');
    expect(c.toColor(half)).toBe('#ff00007f');
    expect(c.toHexColor(RED)).toBe('#FF0000');
    expect(c.toHexColor(half)).toBe('#FF000080');
    expect(c.toRgbString(RED)).toBe('rgb(255, 0, 0)');
    expect(c.toRgbString(half)).toBe('rgba(255, 0, 0, 0.5)');
    expect(c.toHslString(RED)).toBe('hsl(0, 100%, 50%)');
    expect(c.toHslString(half)).toBe('hsla(0, 100%, 50%, 0.5)');
  });

  it('isHexColor', () => {
    for (const v of ['#fff', '#FFF8', '#ffffff', '#ffffff80']) expect(c.isHexColor(v)).toBe(true);
    for (const v of ['fff', '#ff', '#fffff', '#ggg']) expect(c.isHexColor(v)).toBe(false);
  });

  it('addHsl, addHue, addSaturation, addLight', () => {
    expect(c.addHsl(RED, { h: 120, a: -1 })).toBe('#00ff0000');
    expect(c.addHue(RED, 120)).toBe('#00ff00');
    expect(c.addSaturation(RED, -100)).toBe('#808080');
    expect(c.addLight(RED, 50)).toBe('#ffffff');
  });

  it('setHsl, setHue, setSaturation, setLight, setAlpha', () => {
    expect(c.setHsl(RED, { h: 120, l: 25 })).toBe('#008000');
    expect(c.setHue(RED, 240)).toBe('#0000ff');
    expect(c.setSaturation(RED, 0)).toBe('#808080');
    expect(c.setLight(RED, 0)).toBe('#000000');
    expect(c.setAlpha(RED, 0)).toBe('#ff000000');
  });

  it('mulHsl', () => {
    expect(c.mulHsl(RED, { l: 2 })).toBe('#ffffff');
    expect(c.mulHsl(RED, { l: 0 })).toBe('#000000');
  });

  it('addRgb et setRgb', () => {
    expect(c.addRgb(RED, { r: -255, g: 16 })).toBe('#001000');
    expect(c.setRgb(RED, { b: 255, a: 0 })).toBe('#ff00ff00');
  });

  it('invertColor et mixcolor', () => {
    expect(c.invertColor(RED)).toBe('#00ffff');
    expect(c.mixcolor('#000000', '#ffffff')).toBe('#808080');
    expect(c.mixcolor('#000000', '#ffffff', 0)).toBe('#000000');
    expect(c.mixcolor('#000000', '#ffffff', 1)).toBe('#ffffff');
  });

  it('isLight est plus tolérant sur les jaunes', () => {
    expect(c.isLight('#ffffff')).toBe(true);
    expect(c.isLight('#000000')).toBe(false);
    expect(c.isLight('#cccc00')).toBe(true);
    expect(c.isLight('#cc0000')).toBe(false);
  });

  it('randColor respecte les maximums', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    expect(c.randColor()).toBe('#40bfbf');
    expect(c.randColor(360, 100, 0)).toBe('#000000');
    expect(c.randColor(360, 100, 0, 1)).toBe('#0000007f');
  });
});
