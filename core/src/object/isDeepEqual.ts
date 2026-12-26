import { isArray } from '../check/isArray';
import { count } from './count';

export const isDeepEqual = (a: any, b: any): boolean => {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (typeof a === 'object' && a !== null && b !== null) {
    if (isArray(a)) {
      if (a.length !== b.length) return false;
      for (let i = 0, l = a.length; i < l; i++) if (!isDeepEqual(a[i], b[i])) return false;
      return true;
    }
    if (a instanceof Date || b instanceof Date) {
      return a instanceof Date && b instanceof Date && Object.is(a.getTime(), b.getTime());
    }
    if (a instanceof Error) {
      if (!(b instanceof Error)) return false;
      return a.name === b.name && a.message === b.message;
    }
    if (count(a) !== count(b)) return false;
    for (const p in a) if (!isDeepEqual(a[p], b[p])) return false;
    return true;
  }
  return false;
};
