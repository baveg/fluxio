import { describe, expect, it } from 'vitest';
import {
  addItem,
  compact,
  filterItems,
  moveIndex,
  moveItem,
  normalizeIndex,
  range,
  removeIndex,
  removeItem,
  repeat,
  replaceItem,
  setItem,
  setItemIndex,
  sortItems,
  sum,
  uniq,
  updateIndex,
  updateItem,
} from '.';

describe('array', () => {
  it('addItem ajoute à la fin ou à un index, en modifiant le tableau', () => {
    const items = [1, 2];
    expect(addItem(items, 3)).toBe(items);
    expect(addItem(items, 0, 0)).toEqual([0, 1, 2, 3]);
  });

  it('compact retire les valeurs falsy', () => {
    expect(compact([0, 1, '', 'a', null, undefined, false])).toEqual([1, 'a']);
  });

  it('filterItems filtre sur place', () => {
    const items = [1, 2, 3, 4];
    expect(filterItems(items)).toEqual([1, 2, 3, 4]);
    expect(filterItems(items, (v) => v % 2 === 0)).toBe(items);
    expect(items).toEqual([2, 4]);
  });

  it('normalizeIndex gère les index négatifs et circulaires', () => {
    expect(normalizeIndex(-1, 3)).toBe(2);
    expect(normalizeIndex(4, 3)).toBe(1);
    expect(normalizeIndex(5, 0)).toBe(0);
  });

  it('moveIndex déplace un élément', () => {
    expect(moveIndex(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveIndex(['a', 'b', 'c'], -1, 0)).toEqual(['c', 'a', 'b']);
    expect(moveIndex(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c']);
  });

  it('moveItem déplace d’un décalage et ignore un élément absent', () => {
    expect(moveItem(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 'z', 1)).toEqual(['a', 'b', 'c']);
  });

  it('setItemIndex place un élément à un index', () => {
    expect(setItemIndex(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
  });

  it.fails('BUG setItemIndex : un élément absent ne doit rien déplacer', () => {
    expect(setItemIndex(['a', 'b', 'c'], 'z', 0)).toEqual(['a', 'b', 'c']);
  });

  it('range inclut les deux bornes, dans les deux sens', () => {
    expect(range(1, 4)).toEqual([1, 2, 3, 4]);
    expect(range(3, 1)).toEqual([3, 2, 1]);
    expect(range(2, 2)).toEqual([2]);
  });

  it('removeIndex / removeItem', () => {
    expect(removeIndex([1, 2, 3], 1)).toEqual([1, 3]);
    expect(removeItem([1, 2, 1], 1)).toEqual([2, 1]);
    expect(removeItem([1, 2], 9)).toEqual([1, 2]);
    expect(removeItem(null, 1)).toEqual([]);
  });

  it('repeat appelle la fabrique avec l’index', () => {
    expect(repeat(3, (i) => i * 2)).toEqual([0, 2, 4]);
    expect(repeat(0, (i) => i)).toEqual([]);
  });

  it('setItem / replaceItem', () => {
    expect(setItem(['a', 'b'], 1, 'z')).toEqual(['a', 'z']);
    expect(replaceItem(['a', 'b'], 'a', 'z')).toEqual(['z', 'b']);
    expect(replaceItem(['a', 'b'], 'y', 'z')).toEqual(['a', 'b']);
  });

  it('sortItems trie sur place : texte, nombres et dates', () => {
    const items = ['été', 'zoo', 'abri'];
    expect(sortItems(items)).toBe(items);
    expect(items).toEqual(['abri', 'été', 'zoo']);
    expect(sortItems([10, 9, 1], (v) => v)).toEqual([1, 9, 10]);
    expect(sortItems([{ d: new Date(2) }, { d: new Date(1) }], (v) => v.d)).toEqual([
      { d: new Date(1) },
      { d: new Date(2) },
    ]);
  });

  it('sum additionne, avec une marge entre les éléments', () => {
    expect(sum([1, 2, 3])).toBe(6);
    expect(sum([1, 2, 3], 10)).toBe(26);
  });

  it('uniq dédoublonne, avec ou sans projection', () => {
    expect(uniq([1, 2, 2, 3, 1])).toEqual([1, 2, 3]);
    expect(uniq(['b', 'a', 'b'])).toEqual(['b', 'a']);
    expect(uniq([{ id: 1 }, { id: 2 }, { id: 1 }])).toEqual([{ id: 1 }, { id: 2 }]);
    expect(uniq([{ id: 1 }, { id: 2 }, { id: 1 }], (v) => v.id)).toEqual([1, 2]);
  });

  it('updateIndex / updateItem fusionnent les changements dans une copie de l’élément', () => {
    const a = { id: 1, n: 1 };
    expect(updateIndex([a], 0, { n: 2 })).toEqual([{ id: 1, n: 2 }]);
    expect(updateItem([a], a, { n: 3 })).toEqual([{ id: 1, n: 3 }]);
    expect(updateItem([a], { id: 1, n: 1 }, { n: 3 })).toEqual([a]);
    expect(a.n).toBe(1);
  });
});
