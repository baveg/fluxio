import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  pFloat,
  pInt,
  toArray,
  toArrayOf,
  toArrayOfBoolean,
  toArrayOfItem,
  toArrayOfNumber,
  toArrayOfString,
  toAsync,
  toBool,
  toBoolean,
  toDate,
  toDictionary,
  toDictionaryOf,
  toDictionaryOfBoolean,
  toDictionaryOfItem,
  toDictionaryOfNumber,
  toDictionaryOfString,
  toError,
  toFalse,
  toFloat,
  toFloat0,
  toInt,
  toInt0,
  toItem,
  toMe,
  toNbr,
  toNbr0,
  toNull,
  toNumber,
  toStr,
  toString,
  toTime,
  toTrue,
  toVoid,
} from '.';
import { Err } from '../error/Err';

describe('cast', () => {
  it('toArray', () => {
    const list = [1];
    expect(toArray(list)).toBe(list);
    expect(toArray(1)).toEqual([1]);
    expect(toArray(null)).toEqual([]);
    expect(toArray(undefined, [2])).toEqual([2]);
  });

  it('toArrayOf convertit et retire les undefined', () => {
    expect(toArrayOf((v) => (v > 1 ? v * 2 : undefined))([1, 2, 3])).toEqual([4, 6]);
    expect(toArrayOfNumber(['1', 2])).toEqual([1, 2]);
    expect(toArrayOfString([1, 'a'])).toEqual(['1', 'a']);
    expect(toArrayOfBoolean(['true', 0])).toEqual([true, false]);
    expect(toArrayOfItem([{ a: 1 }, 5])).toEqual([{ a: 1 }, {}]);
  });

  it.fails('BUG toArrayOf : une valeur invalide est remplacée par son index (map passe l’index comme défaut)', () => {
    expect(toArrayOfNumber(['1', 'x', 2])).toEqual([1, 2]);
  });

  it('constantes : toTrue, toFalse, toNull, toVoid, toMe, toAsync', async () => {
    expect(toTrue()).toBe(true);
    expect(toFalse()).toBe(false);
    expect(toNull()).toBeNull();
    expect(toVoid()).toBeUndefined();
    expect(toMe(5)).toBe(5);
    expect(await toAsync(5)).toBe(5);
  });

  it('toBoolean / toBool', () => {
    for (const v of [true, 'true', 'OK', 'on', '1', 1]) expect(toBoolean(v)).toBe(true);
    for (const v of [false, 'False', 'ko', 'off', '0', 0]) expect(toBoolean(v)).toBe(false);
    expect(toBoolean('x')).toBeUndefined();
    expect(toBoolean(null, 'défaut')).toBe('défaut');
    expect(toBool).toBe(toBoolean);
  });

  it('toNumber / toNbr tolèrent virgules et unités', () => {
    expect(toNumber('1,5 kg')).toBe(1.5);
    expect(toNumber('-12')).toBe(-12);
    expect(toNumber('abc')).toBeUndefined();
    expect(toNumber('', 7)).toBe(7);
    expect(toNumber(Infinity, 0)).toBe(0);
    expect(toNbr).toBe(toNumber);
    expect(toNbr0('abc')).toBe(0);
  });

  it('pInt / pFloat et leurs variantes', () => {
    expect(pInt('12.9px')).toBe(12);
    expect(pInt('x')).toBeUndefined();
    expect(pFloat('12.9px')).toBe(12.9);
    expect(pFloat('x')).toBeUndefined();
    expect(toInt).toBe(pInt);
    expect(toFloat).toBe(pFloat);
    expect([toInt0('3.2'), toInt0('x')]).toEqual([3, 0]);
    expect([toFloat0('3.2'), toFloat0('x')]).toEqual([3.2, 0]);
  });

  it('toString / toStr', () => {
    expect(toString(12)).toBe('12');
    expect(toString(null)).toBe('');
    expect(toString(undefined, 'défaut')).toBe('défaut');
    expect(toStr).toBe(toString);
  });

  it('toItem / toDictionary', () => {
    const item = { a: 1 };
    expect(toItem(item)).toBe(item);
    expect(toItem([1])).toEqual({});
    expect(toItem(null, { b: 1 })).toEqual({ b: 1 });
    expect(toDictionary(item)).toBe(item);
    expect(toDictionary(null)).toEqual({});
  });

  it('toDictionaryOf convertit les valeurs et retire les undefined', () => {
    expect(toDictionaryOf((v) => (v ? v + 1 : undefined))({ a: 1, b: 0 })).toEqual({ a: 2 });
    expect(toDictionaryOfNumber({ a: '1', b: 'x' })).toEqual({ a: 1 });
    expect(toDictionaryOfString({ a: 1 })).toEqual({ a: '1' });
    expect(toDictionaryOfBoolean({ a: 'on', b: 'x' })).toEqual({ a: true });
    expect(toDictionaryOfItem({ a: { b: 1 }, c: 1 })).toEqual({ a: { b: 1 }, c: {} });
  });

  it('toError garde une Error et enveloppe le reste', () => {
    const e = new Error('x');
    expect(toError(e)).toBe(e);
    expect(toError('ko')).toBeInstanceOf(Err);
    expect(toError('ko').message).toBe('ko');
    expect(toError('ko', 'message', 'Nom')).toMatchObject({ message: 'message', name: 'Nom' });
  });

  describe('toDate / toTime', () => {
    beforeEach(() => {
      vi.useFakeTimers({ now: new Date(2025, 1, 9, 10, 0, 0, 0) });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('convertit dates, timestamps, textes ISO et heures', () => {
      const d = new Date(5);
      expect(toDate(d)).toBe(d);
      expect(toDate(1739059200000).toISOString()).toBe('2025-02-09T00:00:00.000Z');
      expect(toDate('2025-02-09').toISOString()).toBe('2025-02-09T00:00:00.000Z');
      expect(toDate('15:30:45')).toEqual(new Date(2025, 1, 9, 15, 30, 45));
      expect(toDate('15:30')).toEqual(new Date(2025, 1, 9, 15, 30));
    });

    it('valeur nulle : maintenant ou défaut ; valeur invalide : erreur', () => {
      expect(toDate(null)).toEqual(new Date());
      expect(toDate(null, 'défaut')).toBe('défaut');
      expect(() => toDate('invalid')).toThrow('invalid-date');
    });

    it.fails('BUG toDate : une valeur invalide doit renvoyer le défaut (cf. sa JSDoc)', () => {
      expect(toDate('invalid', new Date(0))).toEqual(new Date(0));
    });

    it('toTime renvoie le timestamp', () => {
      expect(toTime(new Date(5))).toBe(5);
      expect(toTime('1970-01-01T00:00:01Z')).toBe(1000);
    });
  });
});
