import { describe, expect, it } from 'vitest';
import * as c from '.';

const UUID = '123e4567-e89b-42d3-a456-426614174000';

/** Vérifie une garde sur des valeurs acceptées puis refusées (les gardes renvoient parfois null au lieu de false). */
const expectCheck = (is: (v: any) => any, yes: any[], no: any[]) => {
  for (const v of yes) expect(is(v), `accepte ${String(v)}`).toBe(true);
  for (const v of no) expect(is(v), `refuse ${String(v)}`).toBeFalsy();
};

describe('check', () => {
  it('types simples', () => {
    expectCheck(c.isArray, [[], [1]], [{}, 'a', null]);
    expectCheck(c.isBoolean, [true, false], [0, 'true', null]);
    expectCheck(c.isString, ['', 'a'], [1, null]);
    expectCheck(c.isStringValid, ['a'], ['', '  ', 1]);
    expectCheck(c.isFunction, [() => 1], [{}, null]);
    expect(c.isFun).toBe(c.isFunction);
    expectCheck(c.isError, [new Error('x')], [{ message: 'x' }]);
    expectCheck(c.isObject, [{}, []], [null, 'a']);
    expectCheck(c.isPromise, [Promise.resolve(), { then: () => {} }], [{}, null]);
  });

  it('dictionnaires', () => {
    expectCheck(c.isDictionary, [{}, { a: 1 }], [[], null, 'a']);
    expectCheck(c.isItem, [{}, { a: 1 }], [[], null, 'a']);
    expectCheck(c.isDictionaryOf(c.isInt), [{}, { a: 1 }], [{ a: 1.5 }, [1]]);
    expectCheck(c.isDictionaryOfNumber, [{ a: 1 }], [{ a: '1' }]);
    expectCheck(c.isDictionaryOfString, [{ a: '1' }], [{ a: 1 }]);
    expectCheck(c.isDictionaryOfBoolean, [{ a: true }], [{ a: 1 }]);
    expectCheck(c.isDictionaryOfItem, [{ a: {} }], [{ a: 1 }]);
  });

  it('dates', () => {
    expectCheck(c.isDate, [new Date(), new Date(NaN)], [0, '2025-01-01']);
    expectCheck(c.isValidDate, [new Date()], [new Date(NaN), 0]);
  });

  it('null et undefined', () => {
    expectCheck(c.isDefined, [null, 0, ''], [undefined]);
    expectCheck(c.isUndefined, [undefined], [null, 0]);
    expect(c.isUndef).toBe(c.isUndefined);
    expectCheck(c.isNil, [null, undefined], [0, '', false]);
    expectCheck(c.isNotNil, [0, '', false], [null, undefined]);
    expectCheck(c.isNot(c.isNil), [0], [null]);
  });

  it('nombres', () => {
    expectCheck(c.isNumber, [0, -1.5], [NaN, Infinity, '1']);
    expect(c.isFloat).toBe(c.isNumber);
    expectCheck(c.isInt, [0, -1], [1.5, '1']);
    expectCheck(c.isUInt, [0, 1], [-1, 1.5]);
    expectCheck(c.isUFloat, [0, 1.5], [-1]);
    expect(c.isPositive).toBe(c.isUFloat);
    expectCheck(c.isNegative, [-1], [0, 1]);
  });

  it('isBetween : bornes incluses et facultatives', () => {
    expect([0, 1, 2, 3, 4].map((v) => c.isBetween(v, 1, 3))).toEqual([false, true, true, true, false]);
    expect(c.isBetween(-99)).toBe(true);
    expect(c.isBetween(5, undefined, 3)).toBe(false);
  });

  it('tableaux typés', () => {
    expectCheck(c.isArrayOf(c.isInt), [[], [1]], [[1.5], {}]);
    expectCheck(c.isArrayOfNumber, [[1]], [['1']]);
    expectCheck(c.isArrayOfString, [['1']], [[1]]);
    expectCheck(c.isArrayOfBoolean, [[true]], [[1]]);
    expectCheck(c.isArrayOfItem, [[{}]], [[1]]);
    expect(c.isItems).toBe(c.isArrayOfItem);
  });

  it('vecteurs', () => {
    expectCheck(c.isVector, [[], [1, 2]], [['a']]);
    [c.isVector1, c.isVector2, c.isVector3, c.isVector4, c.isVector5].forEach((is, i) => {
      expect(is(Array(i + 1).fill(0))).toBe(true);
      expect(is(Array(i + 2).fill(0))).toBe(false);
    });
  });

  it('isEmpty / isNotEmpty', () => {
    expectCheck(c.isEmpty, [{}, [], '', null, undefined], [{ a: 1 }, [0], 'a']);
    expectCheck(c.isNotEmpty, [{ a: 1 }, [0], 'a'], [{}, [], '', null]);
  });

  it('fichiers', () => {
    const file = new File(['a'], 'a.txt');
    const blob = new Blob(['a']);
    expectCheck(c.isFile, [file], [blob, {}]);
    expectCheck(c.isBlob, [blob, file], [{}]);
    expectCheck(c.isFileOrBlob, [file, blob], [{}, null]);
  });

  it('isUuid accepte avec ou sans tirets', () => {
    expectCheck(c.isUuid, [UUID, UUID.replace(/-/g, '')], ['abc', UUID + '0', null]);
  });

  it('isType', () => {
    const samples: Record<string, any> = {
      array: [],
      item: {},
      boolean: true,
      date: new Date(),
      error: new Error('x'),
      file: new Blob([]),
      function: () => 1,
      float: 1.5,
      ufloat: 1.5,
      int: -1,
      uint: 1,
      string: '',
      stringValid: 'a',
      dictionary: {},
    };
    for (const type in samples) {
      expect(c.isType(samples[type], type), type).toBe(true);
      expect(c.isType(null, type), type).toBe(false);
    }
    expect(c.isType(1, 'inconnu')).toBe(false);
  });

  it('getCheck déduit la garde d’une valeur', () => {
    expect(c.getCheck('a')).toBe(c.isString);
    expect(c.getCheck(1)).toBe(c.isFloat);
    expect(c.getCheck(true)).toBe(c.isBoolean);
    expect(c.getCheck([])).toBe(c.isArray);
    expect(c.getCheck({})).toBe(c.isDictionary);
    expect(c.getCheck(null)(5)).toBe(true);
  });

  it('checkError / CheckError', () => {
    expect(c.checkError('age', 'number')).toBeInstanceOf(c.CheckError);
    expect(c.checkError('age', 'number').message).toBe('age is not number');
    expect(c.checkError().message).toBe('property is not valid');
  });

  it('must et ses variantes renvoient la valeur ou lèvent une erreur', () => {
    expect(c.must(0)).toBe(0);
    expect(() => c.must(null)).toThrow('this is not valid');
    expect(() => c.must(1, c.isString, 'nom', 'message fixe')).toThrow('message fixe');
    expect(c.mustExist('a')).toBe('a');
    expect(() => c.mustExist(null, 'user')).toThrow('user is null');
    expect(c.mustNotEmpty([1])).toEqual([1]);
    expect(() => c.mustNotEmpty([], 'liste')).toThrow('liste is empty');
    expect(c.mustFloat(1.5)).toBe(1.5);
    expect(() => c.mustFloat('1', 'n')).toThrow('n is not number');
    expect(c.mustString('a')).toBe('a');
    expect(() => c.mustString(1, 's')).toThrow('s is not string');
  });
});
