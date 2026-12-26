import { afterEach, describe, expect, it, vi } from 'vitest';
import * as s from '.';

// sha256 a son propre fichier : sha256.spec.ts

afterEach(() => {
  vi.useRealTimers();
});

const UUID = '123e4567-e89b-42d3-a456-426614174000';

describe('string', () => {
  it('hexToBase64Url et base64UrlToHex', () => {
    expect(s.hexToBase64Url('ffffff')).toBe('____');
    expect(s.hexToBase64Url('deadbeef')).toBe('3q2-7w');
    expect(s.base64UrlToHex('____')).toBe('ffffff');
    // Le résultat est complété par des zéros jusqu'à un multiple de 3 octets
    expect(s.base64UrlToHex('3q2-7w')).toBe('deadbeef0000');
  });

  it('base64toBlob', async () => {
    const blob = s.base64toBlob('aGVsbG8=', 'text/plain', 2);
    expect(blob.type).toBe('text/plain');
    expect(await blob.text()).toBe('hello');
  });

  it('blobToBase64', async () => {
    // FileReader n'existe pas sous Node
    class FakeFileReader {
      result = '';
      error = new Error('lecture');
      onloadend = () => {};
      onerror = () => {};
      async readAsDataURL(blob: Blob) {
        if (blob.size === 0) return this.onerror();
        this.result = `data:${blob.type};base64,${btoa(await blob.text())}`;
        this.onloadend();
      }
    }
    vi.stubGlobal('FileReader', FakeFileReader);
    expect(await s.blobToBase64(new Blob(['hello'], { type: 'text/plain' }))).toBe('aGVsbG8=');
    await expect(s.blobToBase64(new Blob([]))).rejects.toThrow('lecture');
  });

  it('casses', () => {
    for (const v of ['helloWorld', 'HelloWorld', 'hello-world', 'hello_world', 'Héllo world!']) {
      expect(s.getWords(v)).toEqual(['hello', 'world']);
      expect(s.pascalCase(v)).toBe('HelloWorld');
      expect(s.camelCase(v)).toBe('helloWorld');
      expect(s.kebabCase(v)).toBe('hello-world');
      expect(s.snakeCase(v)).toBe('hello_world');
    }
    expect(s.pascalToKebabCase('fontSize')).toBe('font-size');
    expect(s.pascalToKebabCase('WebkitMask')).toBe('-webkit-mask');
  });

  it('lower, firstLower, upper, firstUpper', () => {
    expect([s.lower('ABC'), s.lower(null)]).toEqual(['abc', '']);
    expect([s.firstLower('ABC'), s.firstLower('')]).toEqual(['aBC', '']);
    expect([s.upper('abc'), s.upper(null)]).toEqual(['ABC', '']);
    expect([s.firstUpper('abc'), s.firstUpper('')]).toEqual(['Abc', '']);
  });

  it('toCp1252', () => {
    expect([...s.toCp1252('Aé€œ😀')]).toEqual([0x41, 0xe9, 0x80, 0x9c, 0x3f]);
  });

  it('humanize', () => {
    expect(s.humanize({ a: 1, b: { c: 2 } })).toBe('a: 1\nb:\n  c: 2');
    expect(s.humanize([1, 'x'])).toBe('1\nx');
    expect(s.humanize(new Error('ko'))).toBe('Error: ko');
    expect(s.humanize(5, 1)).toBe('  5');
  });

  it('removeAccents', () => {
    expect(s.removeAccents('Œuf été')).toBe('OEuf ete');
    expect(s.removeAccents('a-b')).toBe('a b');
  });

  it('cleanSearch, getSearchTags, isSearched', () => {
    expect(s.cleanSearch('  Été ')).toBe('ete');
    expect(s.cleanSearch(null)).toBe('');
    expect(s.getSearchTags({ a: 'Œuf', b: 5 })).toBe('oeuf 5');
    expect(s.getSearchTags(null)).toBe('');
    expect(s.isSearched('Œuf au plat', 'plat OEUF')).toBe(true);
    expect(s.isSearched('Œuf au plat', 'plat riz')).toBe(false);
    expect(s.isSearched('ABC', 'abc', false)).toBe(false);
    expect(s.isSearched(null, '')).toBe(true);
    expect(s.isSearched(null, 'a')).toBe(false);
  });

  it('toJson, toJsonReplacer, fromJson, jsonClone', () => {
    const e = Object.assign(new Error('ko'), { code: 5 });
    expect(s.toJsonReplacer('', e)).toEqual({ name: 'Error', message: 'ko', code: 5 });
    expect(s.toJson({ e, b: new Uint8Array(3) })).toBe(
      '{"e":{"name":"Error","message":"ko","code":5},"b":{"Uint8Array":3}}',
    );
    expect(s.fromJson('{"a":1}')).toEqual({ a: 1 });
    expect(s.fromJson('')).toBeUndefined();
    expect(s.fromJson('{')).toBeUndefined();
    const src = { a: [1] };
    expect(s.jsonClone(src)).toEqual(src);
    expect(s.jsonClone(src)).not.toBe(src);
  });

  it('jsonStringify et jsonParse', () => {
    expect(s.jsonStringify({ a: 1 }, undefined, 1)).toBe('{\n "a": 1\n}');
    const list: any[] = [1];
    list.push(list);
    expect(s.jsonStringify(list)).toBe('[1,[]]');
    expect(s.jsonParse('[1]')).toEqual([1]);
    expect(s.jsonParse('')).toBeNull();
    expect(s.jsonParse('{')).toBeNull();
    expect(s.jsonParse('{', undefined, 'erreur')).toBe('erreur');
  });

  it.fails('BUG jsonStringify : perd les clés d’un objet cyclique (conséquence du bug de by)', () => {
    const obj: any = { n: 1 };
    obj.self = obj;
    expect(s.jsonParse(s.jsonStringify(obj))).toEqual({ n: 1, self: {} });
  });

  it('nextName numérote à partir du deuxième appel', () => {
    expect([s.nextName('test'), s.nextName('test'), s.nextName('autre'), s.nextName('test')]).toEqual([
      'test',
      'test2',
      'autre',
      'test3',
    ]);
  });

  it('padStart et padEnd', () => {
    expect([s.padStart(5, 3), s.padStart('a', 3, '-')]).toEqual(['005', '--a']);
    expect([s.padEnd(5, 3), s.padEnd('a', 3, '-')]).toEqual(['500', 'a--']);
  });

  it('randString et randHex', () => {
    expect(s.randString()).toHaveLength(24);
    expect(s.randString(10, 'a')).toBe('aaaaaaaaaa');
    expect(s.randHex(50)).toMatch(/^[0-9a-f]{50}$/);
    vi.stubGlobal('crypto', undefined);
    expect(s.randString(8, 'xy')).toMatch(/^[xy]{8}$/);
  });

  it('replace', () => {
    expect(s.replace('toto tututoto b!', { toto: 5, b: 'ok' })).toBe('5 tutu5 ok!');
    expect(s.replace('a.b.c', { '.': '-' })).toBe('a-b-c');
  });

  it('setTemplate', () => {
    expect(s.setTemplate('{a} et {a}, {b} {absent}', { a: 5, b: 'ok' })).toBe('5 et 5, ok {absent}');
  });

  it.fails('BUG setTemplate : les valeurs 0 et "" ne sont pas remplacées', () => {
    expect(s.setTemplate('{n} résultat', { n: 0 })).toBe('0 résultat');
  });

  it('truncate', () => {
    expect(s.truncate('abcdef', 4)).toBe('abc…');
    expect(s.truncate('abcd', 4)).toBe('abcd');
    expect(s.truncate('abcdef', 5, '...')).toBe('ab...');
    expect(s.truncate(undefined, 4)).toBe('');
  });

  it('getTr traduit, avec paramètres', () => {
    const tr = s.getTr('test');
    expect(s.getTr('test')).toBe(tr);
    expect(s.trs.test).toBe(tr);
    expect(tr.namespace).toBe('test');
    expect(tr('Bonjour')).toBe('Bonjour');
    tr.update({ Bonjour: 'Hello', 'Salut {}': 'Hi {}!' });
    expect(tr('Bonjour')).toBe('Hello');
    expect(tr`Salut ${'Bob'}`).toBe('Hi Bob!');
    tr.defaults({ Bonjour: 'ignoré', Oui: 'Yes' });
    expect([tr('Bonjour'), tr('Oui')]).toEqual(['Hello', 'Yes']);
    expect(tr.set('Non', 'No')).toBe('No');
    tr.update({ Oui: 'Y' }, true);
    expect(tr.dico).toEqual({ Oui: 'Y' });
  });

  it('setTrChanges met à jour plusieurs espaces et déclenche trsChanged$', () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const off = s.trsChanged$.on(fn);
    vi.advanceTimersByTime(100);
    fn.mockClear();
    s.setTrChanges({ ns1: { a: 'A' }, ns2: { b: 'B' } });
    vi.advanceTimersByTime(100);
    off();
    expect(s.getTr('ns1')('a')).toBe('A');
    expect(s.getTr('ns2')('b')).toBe('B');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('uuid, minifyUuid, prettifyUuid', () => {
    const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(s.uuid()).toMatch(v4);
    expect(s.uuid()).not.toBe(s.uuid());
    vi.stubGlobal('crypto', undefined);
    expect(s.uuid()).toMatch(v4);
    const mini = UUID.replace(/-/g, '');
    expect(s.minifyUuid(UUID)).toBe(mini);
    expect(s.prettifyUuid(mini)).toBe(UUID);
    expect([s.minifyUuid('x'), s.prettifyUuid('x')]).toEqual(['', '']);
  });

  it('extractVersion et versionGte', () => {
    expect([s.extractVersion('app v2.7.0-beta'), s.extractVersion('5'), s.extractVersion(null)]).toEqual([
      '2.7.0',
      '',
      '',
    ]);
    expect(s.versionGte('2.10.0', '2.9.9')).toBe(true);
    expect(s.versionGte('2.7', '2.7.0')).toBe(true);
    expect(s.versionGte('2.6.9', '2.7')).toBe(false);
    expect(s.versionGte(null, '1.0')).toBe(false);
    expect(s.versionGte('1.0', 'x')).toBe(false);
  });
});
