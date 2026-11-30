# fluxio

Librairie **TypeScript** partagée du monorepo `fitness-express`. Elle regroupe les fonctions
utilitaires, une petite couche réactive maison et une bibliothèque de composants Preact, afin
d'éviter de dupliquer la même logique dans les applications.

Trois applications la consomment :

| Application | Ce qu'elle utilise | Stack |
|---|---|---|
| `../front/` | `core` + `ui4` | Preact + Vite |
| `../dashboard/` | `core` + `ui4` | Preact + Vite |
| `../api3/` | `core` uniquement | Fastify + Node, TypeScript ESM |

## Contenu

Le dépôt est un **workspace npm privé** contenant deux paquets :

### `core/` — `@fluxio/core`

Fonctions utilitaires **sans aucune dépendance d'exécution**, utilisables côté navigateur comme
sous Node. Elles sont rangées par thème dans `core/src/` (un fichier par fonction) :

- `array/`, `object/`, `string/`, `number/`, `date/`, `color/` — manipulations de données ;
- `check/`, `cast/`, `types/` — gardes de type, conversions tolérantes, types partagés ;
- `async/` — `debounce`, `throttle`, `retry`, `withTimeout`, `sleep`, `parallel`… ;
- `req/` — client HTTP (fetch et XHR, cache, retry, `formData`) ;
- `html/` — helpers DOM, classes CSS, événements, presse-papier ;
- `storage/`, `env/`, `url/`, `logger/`, `error/`, `glb.ts` — infrastructure ;
- `flux/` — la couche réactive (voir ci-dessous).

### `ui4/` — `@fluxio/ui4`

Composants et hooks **Preact** stylés avec les classes **DaisyUI 4** : `Button`, `Field`, `Form`,
`Modal`, `DataTable`, `Calendar`, `Toast`, `Tooltip`, `Accordion`, `PanZoom`… côté composants, et
`useFlux`, `useAsync`, `useAsyncEffect`, `useInterval`, `useTimeout`, `useCss`, `useIsVisible`…
côté hooks.

`preact ^10` est une **peer dependency** : elle est fournie par l'application, pas par la
librairie. Les classes DaisyUI ne sont générées que si le `tailwind.config.js` du consommateur
inclut `../fluxio/ui4/src/**/*` dans son `content`.

### La couche réactive `Flux`

`Flux<T>` est une **cellule réactive minimale** : `get()`, `set(valeur | (prev) => next, force?)`,
`on(listener)`, `getError()`/`setError()`, `toJSON()`/`toString()`. `set` n'émet rien si la
nouvelle valeur est identique (`===`), sauf en mode `force`. Autour d'elle : `flux()` pour créer
un flux, `pipe()` pour en dériver un autre (pull ou push), `isFlux()`, ainsi que des helpers
prêts à l'emploi (`fluxStored` pour la persistance, `fluxCombine`, `fluxDictionary`, `fluxTimer`,
`fluxUnion`, `fluxProp`…).

Ce n'est **pas** un gestionnaire d'état concurrent de Redux ou Zustand : pas de middleware, pas de
devtools, pas de sélecteurs mémoïsés génériques. C'est une primitive, dimensionnée pour les
besoins du monorepo.

## Installation

fluxio est un **sous-module git**, pas une dépendance npm. Aucune des trois applications ne le
déclare dans ses `dependencies` : elles résolvent directement les **sources** (`core/src`,
`ui4/src`) via des alias TypeScript et bundler.

Depuis la racine du monorepo :

```bash
git submodule update --init fluxio
```

Chaque consommateur déclare ensuite ses alias dans son `tsconfig.json` (`paths`) et dans son
bundler (`vite.config.ts` pour `front/` et `dashboard/`, `esbuild.config.ts` pour `api3/`) :

```jsonc
// tsconfig.json d'un consommateur
"paths": {
  "fluxio": ["../fluxio/core/src"],
  "@fluxio/core": ["../fluxio/core/src"],
  "@fluxio/core/*": ["../fluxio/core/src/*"],
  "@fluxio/ui4": ["../fluxio/ui4/src"]
}
```

`fluxio/` n'a **pas de `node_modules`** : c'est normal, et c'est la raison des erreurs
« Cannot find module `preact` » levées par `tsc --noEmit` quand on type-check depuis `front/` ou
`dashboard/` — un artefact de résolution, pas une régression.

Une conséquence importante : **modifier `fluxio/` modifie immédiatement les trois
applications.** Il n'y a aucune étape de build intermédiaire en développement. Le dossier `dist/`
produit par `npm run build` n'est lu par personne dans le monorepo ; il ne sert qu'à une
publication npm externe.

## Utilisation

Imports réels dans le monorepo :

```ts
// depuis le barrel de core (équivalent à '@fluxio/core' dans api3/)
import { cls, logger, randString, toError } from 'fluxio';
import { fluxStored, isSearched } from '@fluxio/core';

// sous-chemin explicite — utilisé par ui4/ en interne
import { flux } from '@fluxio/core/flux/Flux';

// composants et hooks Preact
import { Button, Field, Form, useFlux, useTr } from '@fluxio/ui4';

// le barrel `fluxio` et `@fluxio/core` pointent vers les mêmes sources :
// respecter le style déjà en place dans le fichier que vous modifiez.
```

Exemple de flux réactif :

```ts
import { flux } from '@fluxio/core/flux/Flux';

const count$ = flux(0);

count$.on((value) => console.log(value)); // écouteur
count$.set(1);                            // notifie
count$.set((n) => n + 1);                 // notifie (2)
count$.set(2);                            // valeur identique : n'émet rien
count$.set(2, true);                      // force l'émission
```

Rappel : `core/` est sans dépendance d'exécution et reste pur en dehors des modules
naturellement impurs (`html/`, `storage/`, `req/`, `flux/`). Une fonction utilitaire n'a pas sa
place dans une application : elle se crée ici.

## Scripts

Depuis `fluxio/` :

```bash
npm run build        # build des deux paquets (tsup)
npm run build:core   # build de @fluxio/core uniquement
npm run build:ui4    # build de @fluxio/ui4 uniquement
```

Par paquet (`cd core` ou `cd ui4`) : `npm run dev` lance `tsup --watch`.

Il n'y a **aucun script `test`, `lint` ni `type-check`** dans ce dépôt.

Les deux scripts shell de la racine ne fonctionnent que **depuis la racine d'un paquet**
(ils opèrent sur `$(dirname "$0")/src`) :

```bash
cd fluxio/core && bash ../index.generator.sh    # régénère les barrels index.ts de core
cd fluxio/ui4  && bash ../index.generator.sh    # régénère les barrels index.ts de ui4
```

`index.generator.sh` réécrit chaque `index.ts` de zéro : **il écrase les barrels existants**,
y compris les lignes commentées. Relire `git diff` après l'avoir lancé.
`index.remover.sh` supprime tous les `index.ts` après confirmation ; il ne les régénère pas.

## Tests

Il n'y a **pas** d'infrastructure de test fonctionnelle ici : `vitest` est présent dans les
`devDependencies` de la racine, mais sans script `test` ni fichier de configuration.

- Un seul vrai spec Vitest : `core/src/string/sha256.spec.ts` (vecteurs NIST, cas UTF-8, repli
  quand `crypto.subtle` est absent). Il se lance à la main :
  ```bash
  cd fluxio && npx vitest run core/src/string/sha256.spec.ts
  ```
- `core/test.flux.ts`, `tests/test.ts` et `tests/LogTable.ts` sont des **scripts Node autonomes**
  (`node:assert`, micro-benchmark, démonstration de `fluxTimer`). Aucun runner ne les ramasse et
  leurs imports relatifs ne correspondent pas à l'arborescence actuelle : ce n'est pas une suite
  de tests verte.

La vérification d'une modification se fait donc **dans les consommateurs** : lancer `front/` et
`dashboard/` pour valider `core` et `ui4`, et le type-check de `api3/` pour la partie serveur.

## Pour aller plus loin

Le fichier [`CLAUDE.md`](CLAUDE.md) de ce dossier contient la documentation de référence destinée
aux agents qui codent ici : inventaire détaillé de `core/src/` et `ui4/src/`, tableau des alias
des trois consommateurs, conventions (un fichier par fonction, barrel par module, Prettier),
cycle de travail recommandé et pièges connus.
