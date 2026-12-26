import { moveIndex } from './moveIndex';

export const setItemIndex = <T>(items: T[], item: T, index: number) => {
  const from = items.indexOf(item);
  if (from === -1) return items;
  return moveIndex(items, from, index);
};
