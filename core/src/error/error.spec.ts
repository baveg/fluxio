import { describe, expect, it } from 'vitest';
import { die, NotImplemented, notImplemented, TimeoutError, timeoutError, TypeError, typeError } from '.';
import { Err } from './Err';

describe('error', () => {
  it('Err déduit son message des données', () => {
    expect(new Err('ko')).toMatchObject({ message: 'ko', name: 'Err', data: 'ko' });
    expect(new Err({ detail: 'détail' }).message).toBe('détail');
    expect(new Err({ title: 'titre', msg: 'msg' }).message).toBe('msg');
    expect(new Err({ code: 1 }).message).toBe('');
    expect(new Err('ko', 'message', 'Nom')).toMatchObject({ message: 'message', name: 'Nom' });
    expect(new Err('ko')).toBeInstanceOf(Error);
  });

  it('notImplemented', () => {
    expect(notImplemented('x')).toBeInstanceOf(NotImplemented);
    expect(notImplemented('x').message).toBe('x is not implemented');
    expect(notImplemented('').message).toBe('not implemented');
  });

  it('timeoutError', () => {
    expect(timeoutError('x')).toBeInstanceOf(TimeoutError);
    expect(timeoutError('x').message).toBe('x timeout');
  });

  it('typeError', () => {
    expect(typeError('age', 'number')).toBeInstanceOf(TypeError);
    expect(typeError('age', 'number').message).toBe('age is not number');
    expect(new TypeError().message).toBe('property is not valid');
  });

  it('die lève l’erreur, convertie si besoin', () => {
    const e = new Error('x');
    expect(() => die(e)).toThrow(e);
    expect(() => die('ko')).toThrow(Err);
    expect(() => die('ko', 'message')).toThrow('message');
  });
});
