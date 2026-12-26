import { describe, expect, it, vi } from 'vitest';
import * as n from '.';

describe('number', () => {
  it('abs, sign, distance', () => {
    expect(n.abs(-2)).toBe(2);
    expect([n.sign(-3), n.sign(0), n.sign(3)]).toEqual([-1, 0, 1]);
    expect(n.distance(2, 5)).toBe(3);
    expect(n.distance(5, 2)).toBe(3);
  });

  it('min, max, clamp', () => {
    expect([n.min(1, 2), n.min(2, 1), n.min(5)]).toEqual([1, 1, 5]);
    expect([n.max(1, 2), n.max(2, 1), n.max(5)]).toEqual([2, 2, 5]);
    expect([n.clamp(-1, 0, 3), n.clamp(2, 0, 3), n.clamp(9, 0, 3)]).toEqual([0, 2, 3]);
    expect(n.clamp(9, 0)).toBe(9);
  });

  it('floor et round', () => {
    expect([n.floor(1.9), n.floor(-1.1), n.floor(1.259, 2)]).toEqual([1, -2, 1.25]);
    expect([n.round(1.5), n.round(1.256, 2), n.round(126, -1)]).toEqual([2, 1.26, 130]);
    expect(Object.is(n.round(-0.2), 0)).toBe(true);
  });

  it('rand', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    expect(n.rand()).toBe(0.5);
    expect(n.rand(10)).toBe(5);
    expect(n.rand(['a', 'b', 'c'])).toBe('b');
    random.mockReturnValue(0);
    expect([n.rand(1, 6), n.rand(6, 1)]).toEqual([1, 1]);
    random.mockReturnValue(0.999999);
    expect(n.rand(1, 6)).toBe(6);
    expect(n.rand(0, 1, 2)).toBe(1);
  });

  it('getBit, setBit, toggleBit', () => {
    expect([n.getBit(0b101, 0), n.getBit(0b101, 1)]).toEqual([true, false]);
    expect(n.setBit(0b100, 0, true)).toBe(0b101);
    expect(n.setBit(0b101, 0, false)).toBe(0b100);
    expect(n.toggleBit(n.toggleBit(0b101, 1), 0)).toBe(0b110);
  });

  it('conversions de bits', () => {
    expect(n.bitsToArray(0b101, 4)).toEqual([true, false, true, false]);
    expect(n.arrayToBits([1, 0, true])).toBe(0b101);
    expect(n.bitsToRecord(0b101, 4)).toEqual({ 0: true, 2: true });
    expect(n.recordToBits({ 0: true, 1: false, 2: 1 })).toBe(0b101);
  });

  it('countBits et invertBits', () => {
    expect(n.countBits(0b1011)).toBe(3);
    expect(n.countBits(0b1011, 2)).toBe(2);
    expect(n.invertBits(0b101, 4)).toBe(0b1010);
  });

  it.fails('BUG invertBits : la longueur par défaut (32) renvoie toujours 0', () => {
    expect(n.countBits(n.invertBits(0))).toBe(32);
  });

  it('constantes VECTOR*_ZERO et VECTOR*_MAX', () => {
    for (let i = 1; i <= 9; i++) {
      expect((n as any)[`VECTOR${i}_ZERO`]).toEqual(Array(i).fill(0));
      expect((n as any)[`VECTOR${i}_MAX`]).toEqual(Array(i).fill(Number.MAX_VALUE));
    }
  });

  it('opérations de vecteurs', () => {
    expect(n.addVector([1, 2], [10, 20])).toEqual([11, 22]);
    expect(n.subVector([10, 20], [1, 2])).toEqual([9, 18]);
    expect(n.mulVector([1, 2], [10, 20])).toEqual([10, 40]);
    expect(n.minVector([1, 5], [4, 2])).toEqual([1, 2]);
    expect(n.maxVector([1, 5], [4, 2])).toEqual([4, 5]);
    expect(n.clampVector([-1, 5, 2], [0, 0, 0], [3, 3, 3])).toEqual([0, 3, 2]);
    expect(n.mergeVector([1, 2, 3], [undefined, 20, undefined])).toEqual([1, 20, 3]);
    expect(n.opVector([1, 2], [3, 4], (a, b) => a * 10 + b)).toEqual([13, 24]);
    expect(n.op3Vector([1], [2], [3], (a, b, c) => a + b + c)).toEqual([6]);
  });

  it('erreurs de vecteurs : l’argument fautif est nommé', () => {
    const add = (a: any, b: any) => a + b;
    expect(n.vectorError('b').message).toBe('VectorError (b)');
    expect(() => n.opVector(null as any, [1], add)).toThrow('VectorError (a)');
    expect(() => n.opVector([1], [1, 2] as any, add)).toThrow('VectorError (b)');
    expect(() => n.op3Vector([1], [1], null as any, add)).toThrow('VectorError (c)');
    expect(() => n.op3Vector([1], [1], [1, 2] as any, add)).toThrow('VectorError (c)');
  });

  it('eqVector et cloneVector', () => {
    expect(n.eqVector([1, 2], [1, 2])).toBe(true);
    expect(n.eqVector([1, 2], [1, 3])).toBe(false);
    expect(n.eqVector([1, 2] as any, [1])).toBe(false);
    expect(n.eqVector(null, null)).toBe(true);
    expect(n.eqVector([1], null)).toBe(false);
    const v = [1, 2] as const;
    expect(n.cloneVector(v)).toEqual(v);
    expect(n.cloneVector(v)).not.toBe(v);
  });

  it('toVector1 à toVector9 complètent avec la valeur par défaut', () => {
    for (let i = 1; i <= 9; i++) {
      const toVector = (n as any)[`toVector${i}`];
      expect(toVector(5, 0)).toEqual([5, ...Array(i - 1).fill(0)]);
      expect(toVector(Array(12).fill(1))).toEqual(Array(i).fill(1));
    }
    expect(n.toVector3([1, undefined, 3], 0)).toEqual([1, 0, 3]);
  });
});
