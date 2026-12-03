// Les ligatures ne se décomposent pas en NFD : sans ce remplacement, « œ » finit en espace et une
// recherche « oeuf » ne trouve pas « Œuf ». Majuscules en `OE` / `AE` pour que `getWords` ne coupe
// pas « BŒUF » en deux mots.
const LIGATURES: Record<string, string> = { œ: 'oe', Œ: 'OE', æ: 'ae', Æ: 'AE' };

export const removeAccents = (v: string) =>
  v
    .replace(/[œŒæÆ]/g, (c) => LIGATURES[c] ?? c)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w]/g, ' ');
