# CLAUDE.md

Instructions pour travailler dans `fluxio/` — la **librairie partagée** du monorepo
`fitness-express`.

`fluxio/` est un **sous-module git** (dépôt propre : `https://github.com/baveg/fluxio.git`, branche
`main`, déclaré dans le `.gitmodules` de la racine). Il est consommé **en sources** par trois
applications du monorepo :

- `../front/` — site public (Preact + Vite) ;
- `../dashboard/` — backoffice d'administration (Preact + Vite) ;
- `../api3/` — API v3 (Fastify + Node, TypeScript ESM).

## Ce que contient la librairie — et ce qu'elle **n'est pas**

fluxio est d'abord une **librairie de fonctions utilitaires TypeScript** (tableaux, objets,
chaînes, dates, couleurs, HTTP, DOM, stockage, logging). Elle contient **en plus** une petite
couche réactive maison (`Flux<T>` + `flux*`) et une bibliothèque de composants Preact (`ui4`).

Ce n'est **pas** un gestionnaire d'état concurrent de Redux/Zustand : `Flux<T>` est une cellule
réactive (`get`/`set`, abonnements, quelques opérateurs dérivés) qui tient dans un fichier
d'environ 440 lignes. Ne pas lui prêter des fonctionnalités qu'il n'a pas (pas de middleware, pas
de devtools, pas de sélecteurs mémoïsés génériques).

## Structure du dépôt

```
fluxio/
├── package.json          # workspace npm privé (core, ui4), agrège les scripts de build
├── package-lock.json
├── tsup.config.ts        # config tsup à la racine — morte, il n'y a pas de src/ à la racine
├── index.generator.sh    # régénère les barrels index.ts — dangereux, voir « Scripts »
├── index.remover.sh      # supprime tous les barrels index.ts
├── vite-env.d.ts         # /// <reference types="vite/client" /> — aucun paquet ne l'inclut
├── .prettierrc
├── .vscode/              # seul extensions.json est versionné (recommande Prettier)
├── README.md
├── core/                 # @fluxio/core — utilitaires + Flux
├── ui4/                  # @fluxio/ui4 — composants et hooks Preact (DaisyUI 4)
└── tests/                # scripts de démonstration manuels, PAS un paquet npm
```

Il n'existe **que deux paquets npm** : `core` et `ui4` (`"workspaces": ["core", "ui4"]`). Le
dossier `tests/` n'est ni un paquet, ni un workspace, ni une suite de tests exécutable — voir la
section « Tests et vérification ».

À la racine de `fluxio/`, il n'y a **ni `tsconfig.json` ni `node_modules`** : la configuration
TypeScript vit dans `core/tsconfig.json` et `ui4/tsconfig.json`.

## Paquets

### `core/` — `@fluxio/core`

- **Zéro dépendance d'exécution.** Fonctionne dans un navigateur comme sous Node : les accès à
  `window`, `document`, `localStorage`, `indexedDB` ou `history` passent par `glb` et sont gardés.
- `package.json` :
  - `exports` : `"."` → `./src/index.ts` et `"./*"` → `./src/*.ts`. Les consommateurs résolvent
    donc **les sources**, pas `dist/`.
  - `main`/`module`/`types` pointent vers `dist/index.js|.mjs|.d.ts` — utile uniquement pour une
    publication npm externe.
  - scripts : `build` (`tsup`), `dev` (`tsup --watch`), `test` et `test:watch` (vitest d'`api3`).
- `tsup.config.ts` : entrée `src/index.ts`, `esm` + `cjs`, `dts`, `clean`, `sourcemap`.
- `tsconfig.json` : cible ES2020, `module ESNext`, `moduleResolution: bundler`, `strict`,
  `jsx: react-jsx`, `jsxImportSource: preact`, `lib` ES2020 + DOM, `rootDir: "."`,
  `outDir: ./dist`. Son `include` (`**/*.ts`) ramasse aussi `test.flux.ts` et `tsup.config.ts`.

### `ui4/` — `@fluxio/ui4`

- Composants et hooks **Preact** stylés avec les classes **DaisyUI 4** (la génération des classes
  est faite par Tailwind côté consommateur, voir plus bas).
- `peerDependencies` : `preact ^10.0.0`. `dependencies` : `@fluxio/core: "*"`.
- `exports` : `"."` → `./src/index.ts` uniquement. Ce champ n'est **lu par personne** dans le
  monorepo : les consommateurs passent par des alias, et `front/` comme `dashboard/` déclarent
  `@fluxio/ui4/*` dans leurs `paths`. Un import par sous-chemin marche donc en pratique, mais la
  règle reste d'importer depuis `@fluxio/ui4`.
- `tsup.config.ts` : comme `core`, plus `external: ['preact']`.
- `tsconfig.json` : comme `core`, mais `rootDir: ".."` et
  `paths: { "@fluxio/core/*": ["../core/src/*"] }` — **seuls les sous-chemins** de `@fluxio/core`
  sont résolus, pas le barrel.
- `src/global.d.ts` déclare les modules `*.css`. Sept composants importent leur propre feuille
  (`DataTable`, `Field`, `FieldPad`, `Modal`, `Portal`, `Progress`, `SelectInput`) : c'est le
  Vite du consommateur qui la traite.
- `src/index.css` (`@tailwind utilities` + utilitaire `.center`) n'est importé par aucun
  consommateur.

`ui4/src/index.ts` réexporte `./components`, `./hooks`, `./utils`.

## `core/src/` — une fonction par fichier, un barrel par module

`core/src/index.ts` réexporte les 18 modules thématiques (`export * from './<module>';`) puis
`./glb`. Chaque module a son propre `index.ts` qui réexporte ses fichiers un par un.

| Module | Rôle | Exemples représentatifs |
|---|---|---|
| `array/` | Opérations sur tableaux, avec index négatif/circulaire | `range`, `uniq`, `sortItems`, `normalizeIndex`, `moveIndex`, `setItem`, `sum` |
| `async/` | Contrôle du temps et de l'exécution asynchrone | `debounce`, `throttle`, `sleep`, `defer`, `retry`, `withRetry`, `withTimeout`, `withCache`, `parallel`, `onInterval`, `onTimeout`, `combineOffs` |
| `cast/` | Conversions tolérantes (ne jettent pas) | `toNumber`, `toBoolean`, `toDate`, `toArray`, `toString`, `toItem`, `toError`, `toDictionary`, `toVoid` |
| `check/` | Gardes de type et assertions | `isString`, `isArray`, `isDictionaryOf`, `isUuid`, `isBetween`, `isEmpty`, `isType`, `must`, `mustExist`, `mustString` |
| `color/` | Conversions et manipulations de couleurs | `toRgb`, `toHsl`, `toHexColor`, `addRgb`, `setHsl`, `mixcolor`, `invertColor`, `isLight`, `stringToColor` |
| `date/` | Dates, durées, formats en français, heure serveur (fichier unique `date.ts`) | `SECOND`…`YEAR`, `getISOWeek`, `getISOYear`, `isoWeekToDate`, `addWeek`, `startOfWeek`, `diffInDays`, `formatDate`, `formatDuration`, `serverDate`, `syncServerTime`, `timeOffset$` |
| `env/` | Lecture typée de `process.env` (fichier unique `env.ts`) | `envString`, `envInt`, `envFloat`, `envBoolean`, `envJson` |
| `error/` | Classes d'erreurs et arrêt contrôlé | `die`, `NotImplemented` (`notImplemented`), `TimeoutError`, `TypeError` (`typeError`) — `Err` existe mais est **hors barrel** |
| `flux/` | **Cœur réactif** | `Flux`, `flux`, `pipe`, `isFlux`, `fluxStored`, `fluxCombine`, `fluxDictionary`, `fluxEvent`, `fluxProp`, `fluxTimer`, `fluxUnion`, `fluxUndefined`, `findFlux` |
| `html/` | Helpers DOM, événements et CSS-in-JS | `cls`, `createEl`, `setEl`, `onEvent`, `onClickOutside`, `onElMove`, `onDragEvent` (glisser souris / tactile / stylet et molette : `start` / `move` / `end`, `x`/`y`/`z`, pointer events + capture), `stopEvent`, `getInputValue`, `clipboard`, `overlay`, `Css`/`clsx` (`css.ts`), `style`, `responsive`, `clearBrowser`/`reloadBrowser` (`browser.ts`) — `getElBounds` existe mais est **hors barrel** |
| `logger/` | Logger à tags | `logger('tag')` (renvoie l'interface `Logger` : `d`/`i`/`w`/`e`), `log`, `setLog`, `logFun` |
| `number/` | Nombres et vecteurs | `clamp`, `round`, `floor`, `rand`, `min`, `max`, `abs`, `sign`, `bit`, `distance`, `VECTOR2_ZERO`/`VECTOR4_ZERO`, `addVector` (`vector.ts`) |
| `object/` | Objets et dictionnaires | `getPath`, `merge`, `deepClone`, `deepForEach`, `deepReplace`, `getChanges`, `isDeepEqual`, `getEntries`, `fromEntries`, `ioc`, `singleton`, `topCamelCase`/`deepCamelCase`/`topSnakeCase`/`deepSnakeCase` |
| `req/` | **Client HTTP maison** (fetch + XHR, retry, cache, formData) | `req`, `reqFetch`, `reqXHR`, `reqBlob`, `reqCache`, `formData`, `ReqError`, `reqError` |
| `storage/` | Stockage clé/valeur asynchrone (`DataStore`) avec replis | `getStorage`, `jsonStorage` (localStorage), `dbStorage` (IndexedDB), `ramStorage`, `setStorageProvider`, `DEFAULT_STORAGE_PROVIDER` |
| `string/` | Chaînes et encodages | `tr`, `setTemplate`, `isSearched`, `humanize`, `truncate`, `camelCase`/`kebabCase`/`snakeCase` (`cases.ts`), `uuid`, `sha256`, `base64Url`, `toJson`/`toJsonReplacer`/`jsonParse`/`jsonStringify`, `toCp1252`, `versionGte`, `pad`, `removeAccents` |
| `types/` | Types partagés (aucun code exécutable) | `Dictionary`, `Item`, `Vector`/`Vector1`…`Vector9`, `Listener`, `NextState`, `SetState`, `Unsubscribe`, `Callback`, `Check`, `Bit`, `Eq`, `Writable` |
| `url/` | URL, paramètres et routage | `pathJoin`, `createUrl`, `getUrlParams`, `setUrlParams`, `url$`, `urlParams$`, `urlSegments$`, `navTo`, `navBack`, `getExt`, `isOnLine$` |
| `glb.ts` | Global cross-plateforme | `glb`, `G` (référence `globalThis`/`window`/`global`) |

Le type `Comp` (contenu ou composant Preact) n'est pas dans `core/types/` : il vit dans
`ui4/src/utils/comp.ts`.

**Barrels incomplets.** `error/Err.ts` et `html/getElBounds.ts` ne sont pas réexportés par leur
`index.ts`. Ils ne sont accessibles que par sous-chemin (`@fluxio/core/error/Err`,
`@fluxio/core/html/getElBounds`) et servent en interne (`toError`, `onEvent`, `SelectInput`).

**Effets de bord à l'import.** Importer le barrel (`from 'fluxio'`) n'est pas neutre :

- `url/router.ts` s'abonne à `hashchange`/`popstate` et synchronise `url$` dès que `history` et
  `location` existent (navigateur) ;
- `date/date.ts` crée `timeOffset$ = fluxStored('timeOffset$', 0, …)`, ce qui instancie
  `getStorage()` : IndexedDB dans un navigateur, et sous Node, faute d'`indexedDB` et de
  `localStorage`, un stockage en mémoire ;
- `date/date.ts` polyfille `Date.now` s'il est absent.

### `core/src/flux/` en détail

`Flux.ts` définit `class Flux<T>` :

- **état** : `get()`, `set(next, force?)`, `notify()`, `getError()`/`setError()`, `clear()`,
  `getter()`/`setter()`, `toJSON()`/`toString()`, `key`. `set` accepte une fonction de mise à jour
  et **n'émet rien si la valeur est identique** au sens de `isEqual` (`===`), sauf `force` ;
- **abonnements** : `on(onValue?, onError?)` renvoie la fonction de désabonnement ; `onRepeat`,
  `off`, `wait(filter?)` (attend une valeur qui passe `filter`, `isDefined` par défaut), et le
  crochet `onListeners` ;
- **dérivés** (renvoient un `Pipe`) : `pipe`, `map`, `mapAsync`, `filter`, `debounce`,
  `throttle`, `delay`, `scan`.

`Pipe` (même fichier) étend `Flux` et relie un flux à une source en mode pull ou push.
`ReadonlyFlux<T>` retire les méthodes d'écriture. Fabriques : `flux(init)`, `pipe(...)` ; garde :
`isFlux`.

`findFlux(key, factory)` tient un **registre global** de flux par clé : même clé, même instance.

`fluxStored(key, startValue, clean?, factory?, storage = getStorage())` :

- passe par `findFlux` : **la clé est globale**. Un second appel avec la même clé renvoie
  l'instance existante et **ignore** ses propres `startValue`, `clean`, `factory` et `storage` ;
- le chargement est **asynchrone** : `get()` renvoie `startValue` tant que le stockage n'a pas
  répondu, puis la valeur lue (passée par `clean`) ou, à défaut, celle de `factory` ;
- l'écriture est différée (`throttle(100)`) et n'a lieu qu'après le chargement initial ;
- stockage par défaut : `getStorage()` → `DEFAULT_STORAGE_PROVIDER`, soit IndexedDB, puis
  `localStorage` (`jsonStorage`), puis la mémoire (`ramStorage`). `setStorageProvider` le remplace.

`front/` et `dashboard/` passent `jsonStorage('auth')` (localStorage, préfixe `auth:`) pour
`auth$`, `authStep$`, `authEmail$` et `authTmpPassword$` (`src/api/base.ts`).

## `ui4/src/`

- `components/` — exportés par le barrel : `Accordion`, `Anim`, `BackButton`, `Button`,
  `Calendar`, `Carrousel`, `DataTable`, `ErrorToast`, `Field`, `FieldPad`, `Form`, `Grid`,
  `Iframe`, `Img`, `Loading`, `Modal`, `PanZoom`, `Portal` (`openPortal`), `Progress`, `TabPanel`,
  `Toast` (`showToast`), `Tooltip`, `Tr`, `UploadButton`, `Window`, plus `types`.
- `Field` `int` / `float` + prop `number` (`true` ou `NumberOptions`, désactivé par défaut) : joystick
  `FieldPad` (glisser vertical ou horizontal qui multiplie la valeur, plus vite en s'éloignant du point d'appui,
  le point du joystick suivant le glisser ; molette ± 1 pas par cran ; clic = focus du champ), ↑ / ↓, bornes
  `min` / `max`, sans delay. `FieldPad` écrit dans l'`<input>` voisin et émet `input`, comme une saisie.
- `Field` `type="file"` (+ `accept`) : valeur `File | undefined` passée telle quelle (pas de conversion en texte,
  sans delay), nom du fichier affiché, clic ou glisser-déposer pour importer, ✕ pour retirer. Avec `fluxStored`, le
  `File` est gardé tel quel en IndexedDB.
- `components/` — **hors barrel** : `SelectInput` (liste déroulante avec recherche, utilisée en
  interne par `Field`) et `Table` (`Table`, `TableHead`, `Row`, `Cell`…, importé nulle part).
  `components/index.ts` commence par une ligne commentée `// export * from './fields';`.
- `hooks/` — `useFlux` (+ `useFluxState`, `useFluxItem`, `useFluxMemo`), `useAsync`,
  `useAsyncEffect`, `usePromise`, `useInterval`, `useTimeout`, `useConstant`, `useCss`, `useOver`,
  `useIsVisible`, `useSingleton`, `useTr`, `useAnimState`.
- `utils/` — `comp` (type `Comp` + rendu d'un contenu ou d'un composant), `getLangIcon`.

Les imports internes de `ui4` ciblent des **sous-chemins explicites** de `@fluxio/core`
(`@fluxio/core/html/cls`, `@fluxio/core/flux/Flux`, …), jamais le barrel : c'est le seul format
que résout `ui4/tsconfig.json`, et il garde un graphe de dépendances lisible.

## Comment les consommateurs importent fluxio

**Aucun des trois consommateurs ne déclare `fluxio` dans ses `dependencies`.** Ils résolvent les
**sources** via des alias, jamais via npm, et `fluxio/` n'a **pas de `node_modules` à lui** :
c'est la cause structurelle des erreurs de résolution de `preact`/`lucide-preact` quand on
type-check `ui4`, et la raison pour laquelle les fronts épinglent `preact` dans leur Vite.

| Consommateur | `tsconfig.json` → `paths` | Alias du bundler | Particularités |
|---|---|---|---|
| `front/` | `fluxio`, `@fluxio/core`, `@fluxio/core/*` → `../fluxio/core/src` ; `@fluxio/ui4`, `@fluxio/ui4/*` → `../fluxio/ui4/src` | `vite.config.ts` (`resolve.alias`) : mêmes cibles, plus `preact`, `preact/jsx-dev-runtime` et `lucide-preact` épinglés sur `front/node_modules` | `server.fs.allow: ['..']`, `optimizeDeps.exclude` sur `fluxio`, `@fluxio/core`, `@fluxio/ui4` |
| `dashboard/` | mêmes noms plus `fluxio/*`, cibles en `…/src/index` | `vite.config.ts` : mêmes alias et même épinglage sur `dashboard/node_modules`, plus un alias `fluxio/ui` → `ui4/src` que rien n'utilise | — |
| `api3/` | `fluxio`, `@fluxio/core` → `../fluxio/core/src` | `esbuild.config.ts` et `vitest.config.ts` : les deux mêmes alias | `include` contient `../fluxio/**/*` : le type-check d'`api3` ramasse **tout** `fluxio/`, `ui4` compris |

`api3` n'utilise que `core`. `fluxio` (sans scope) et `@fluxio/core` sont **deux alias
équivalents** vers les mêmes sources. `'fluxio'` est le style dominant dans les trois
applications ; `@fluxio/core` n'apparaît que dans une poignée de fichiers de `front/` et
`api3/`. `ui4` s'importe par `@fluxio/ui4` (une seule exception par sous-chemin :
`front/src/components/landing/ProgressFeatureSection.tsx`). Respecter le style du fichier
modifié ; dans un nouveau fichier, préférer `fluxio`.

Conséquences pratiques :

- **Modifier `fluxio/` modifie instantanément les trois applications.** Il n'y a pas d'étape de
  build intermédiaire en développement.
- `dist/` (produit par `npm run build`) n'est lu par personne dans le monorepo. Il ne sert qu'à
  une publication npm externe.
- Les classes DaisyUI écrites dans `ui4/` ne sont générées que si le `content` du
  `tailwind.config.js` du consommateur inclut `../fluxio/ui4/src/**/*` — c'est le cas dans
  `front/` et `dashboard/`. Ne pas retirer cette ligne.
- Dans les composants des applications, attacher les écouteurs DOM avec `onEvent` (il renvoie
  la fonction de désabonnement), un `useEffect` par écouteur :
  `useEffect(() => onEvent(target, 'type', handler), [])`. Plusieurs désabonnements se combinent
  avec `combineOffs(...offs)`.

## Scripts

Depuis `fluxio/` (ils supposent un `npm install` dans `fluxio/`, qui n'a pas été fait — voir
« Pièges connus ») :

```bash
npm run build        # npm run build --workspaces → tsup dans core/ puis ui4/
npm run build:core   # npm run build -w @fluxio/core
npm run build:ui4    # npm run build -w @fluxio/ui4
```

Par paquet (`cd core` ou `cd ui4`) : `npm run dev` lance `tsup --watch`.

`core/` a en plus `npm test` et `npm run test:watch` (voir « Tests et vérification »). Il n'y a **aucun script
`lint` ni `type-check`** dans `fluxio/`.

### `index.generator.sh` et `index.remover.sh`

Les deux scripts cherchent `src/` **à côté d'eux-mêmes** (`$(dirname "$0")/src`), pas dans le
dossier courant. Rangés à la racine de `fluxio/`, qui n'a pas de `src/`, ils **échouent toujours
tels quels**, y compris depuis un paquet :

```bash
cd fluxio/core && bash ../index.generator.sh   # → Error: src directory not found at ../src
```

Invocation qui fonctionne (vérifiée sur une copie de `core/`) — `$0` vaut alors `bash`, donc
`src/` est cherché dans le dossier courant :

```bash
cd fluxio/core && bash -c "$(cat ../index.generator.sh)"
git diff -- src    # relire avant tout commit
```

`index.generator.sh` réécrit chaque `index.ts` de zéro : une ligne vide, une ligne
`export * from './<nom>';` par fichier `*.ts` (hors `index.ts` et `*.spec.ts`), puis une ligne
par sous-dossier, récursivement, dans l'ordre du glob shell. Sur `core/` dans son état actuel, il
ajoute `Err` et `getElBounds` aux barrels, réordonne ceux d'`error/`, `flux/`, `object/`, `req/`
et `string/`, et place `./glb` en tête de `core/src/index.ts`.

> ⚠️ **Ne jamais lancer le générateur sur `ui4/`.** Il ne voit que les `*.ts`, pas les `*.tsx` :
> il **vide** `components/index.ts`, retire `getLangIcon` de `utils/index.ts` et ajoute
> `export * from './global.d';` à `src/index.ts`.

En pratique, **les barrels se tiennent à la main** ; le générateur n'est qu'un outil de
reconstruction pour `core/`.

`index.remover.sh` résout `src/` de la même façon (et échoue donc de même). Il liste les
`index.ts` puis demande confirmation (`y/N`) avant de les supprimer, sans les régénérer : c'est un
outil de remise à zéro, pas une étape du cycle de travail.

## Tests et vérification — état réel

`core/` a une suite Vitest : **un spec par module** (`core/src/<module>/<module>.spec.ts`), plus
`core/src/string/sha256.spec.ts`. `types/` n'en a pas (aucun code exécutable). `ui4/` n'a aucun test.

- Lancement **sous WSL**, avec le vitest d'`api3` (binaires natifs Linux, `api3/node_modules` requis) :

  ```bash
  cd fluxio/core && npm test                          # toute la suite
  cd fluxio/core && npm test -- src/date/date.spec.ts # un seul fichier
  ```

  Le run peut créer `core/node_modules/.vite/` (cache, gitignoré, supprimable).
- `core/vitest.config.ts` fixe le fuseau à `Europe/Paris` et charge d'abord `src/index.ts` : `async`, `date`,
  `flux`, `storage` et `string` s'importent en cycle, et importer l'un d'eux en premier peut échouer
  (`getStorage is not a function`).
- Pas de jsdom : `html.spec.ts` définit un DOM minimal, à compléter si un helper utilise une autre API.
- Bug connu mais pas encore corrigé : l'écrire en `it.fails('BUG …')` avec le comportement attendu. Le test devient
  rouge une fois le bug corrigé : remplacer alors `it.fails` par `it`. Il n'y en a aucun au 2026-12-26.
- Toute nouvelle fonction de `core/` s'accompagne d'un test dans le spec de son module.
- Les autres fichiers de vérification sont des **scripts Node autonomes**, basés sur
  `node:assert` et non ramassés par un runner :
  - `core/test.flux.ts` — vérifie `fluxProp` puis fait un micro-benchmark pull vs push. Ses
    imports relatifs (`./Flux`, `./fluxProp`) ne correspondent pas à son emplacement à la racine
    de `core/` : il ne s'exécute pas tel quel.
  - `tests/test.ts` et `tests/LogTable.ts` — démonstration manuelle de `fluxTimer` avec
    `.scan()`/`.throttle()`/`.map()` et un tableau de log ; imports en `../src/...` qui ne
    pointent pas vers `core/src/` depuis `tests/`.
- Ne pas présenter `tests/` comme une suite de tests.

### Type-check et baseline

TypeScript étant du JavaScript pur, le `tsc` d'`api3` tourne aussi sous Windows :

```bash
cd fluxio && node ../api3/node_modules/typescript/bin/tsc --noEmit -p core
cd fluxio && node ../api3/node_modules/typescript/bin/tsc --noEmit -p ui4
```

Baseline relevée le 2026-12-26 (TypeScript 5.9) :

- **`core`** : 34 erreurs, **aucune dans le code livré** — `test.flux.ts` (9), `tsup.config.ts`
  (1, `tsup` introuvable), les `*.spec.ts` (24, conséquences de `vitest` introuvable). Toute erreur dans un autre
  fichier de `core/src/` est une régression.
- **`ui4`** : 377 erreurs, pour l'essentiel en cascade de `preact` introuvable : inexploitable
  seul. `ui4` se vérifie dans `front/` et `dashboard/` (sous WSL), dont les baselines `tsc` sont
  dans leurs `CLAUDE.md`.
- **`api3` → `npm run type-check`** : 488 erreurs — 451 dans `fluxio/ui4`, 12 dans les fichiers
  annexes de `fluxio` (`test.flux.ts`, `tsup.config.ts`, `tests/`), 20 dans `core/src`
  (18 `*.spec.ts`, `url/createUrl.ts` ×2) et 5 dans `api3/src`. Pour juger une modification de
  `core`, filtrer `ui4` et comparer aux 37 lignes restantes :

  ```bash
  cd api3 && npm run type-check 2>&1 | grep 'error TS' | grep -v '^\.\./fluxio/ui4'
  ```

## Conventions

- **Une fonction ou une classe par fichier**, nom de fichier = nom de l'export. Fonctions en
  `camelCase`, classes et types en `PascalCase`.
- `core/` reste **sans dépendance d'exécution**. Les effets de bord tolérés sont ceux inhérents au
  domaine (`html/` touche le DOM, `storage/` le stockage, `req/` le réseau, `flux/` les
  abonnements). Partout ailleurs : fonctions pures, retour de nouvelles valeurs, pas de mutation
  des arguments. Ne pas ajouter d'effet de bord à l'import (voir la liste plus haut).
- Dans `core/`, importer par **chemin relatif de fichier** (`../check/isString`) : c'est le style
  très majoritaire, et il limite les cycles entre barrels.
- Les **imports dans `ui4/` ciblent les sous-chemins** de `@fluxio/core` et non le barrel.
- Ajouter un utilitaire :
  1. créer `core/src/<module>/<nom>.ts` avec un `export` nommé ;
  2. ajouter `export * from './<nom>';` **à la main** dans `core/src/<module>/index.ts` ;
  3. si le module est nouveau, ajouter `export * from './<module>';` dans `core/src/index.ts` ;
  4. type-check de `core` et d'`api3` filtré (voir la baseline), puis vérifier `front/` et
     `dashboard/` avant de committer.
- Ajouter un composant ou un hook : nouveau fichier dans `ui4/src/components/` (ou `hooks/`),
  export ajouté à la main dans le barrel du dossier, dans l'ordre alphabétique en place. Prévoir
  la classe DaisyUI correspondante : le style est généré par le Tailwind du consommateur.
- **Prettier fait foi** (`.prettierrc`) : `semi`, `singleQuote`, `jsxSingleQuote: false`,
  `trailingComma: all`, `printWidth: 120`, `tabWidth: 2`, `arrowParens: always`,
  `experimentalTernaries: true`, `endOfLine: lf`.
- **Ne jamais dupliquer un utilitaire** dans une application : sa place est ici, dans `core`.
- Version : `fluxio/package.json`, `core/package.json` et `ui4/package.json` portent la même
  version (`0.2.0` aujourd'hui) et doivent être incrémentés **ensemble**.
- Les identifiants (fonctions, types) sont en anglais ; les commentaires et messages peuvent
  rester en français.

## Schémas (Markdown)

### Organisation de la librairie et flux de consommation

```mermaid
flowchart LR
    subgraph CORE["core/ — paquet @fluxio/core"]
        direction TB
        SRC["core/src/&lt;module&gt;/&lt;fn&gt;.ts<br/>une fonction par fichier"]
        MODIDX["core/src/&lt;module&gt;/index.ts<br/>barrel du module, tenu à la main"]
        ROOTIDX["core/src/index.ts<br/>barrel racine"]
        SRC --> MODIDX --> ROOTIDX
    end

    subgraph UI4["ui4/ — paquet @fluxio/ui4"]
        direction TB
        COMP["ui4/src/components/*.tsx"]
        HOOK["ui4/src/hooks/*.ts"]
        UIIDX["ui4/src/index.ts"]
        COMP --> UIIDX
        HOOK --> UIIDX
    end

    GEN["index.generator.sh<br/>reconstruction de core/ seulement"]
    TSUP["tsup<br/>npm run build"]
    DIST["core/dist et ui4/dist<br/>esm + cjs + d.ts"]
    NPM["publication npm externe"]

    MODIDX -. "peut être réécrit par" .-> GEN
    ROOTIDX --> TSUP
    UIIDX --> TSUP
    TSUP --> DIST
    DIST -. "seul usage de dist" .-> NPM

    subgraph CONSUMERS["Consommateurs — import des sources par alias"]
        direction TB
        FRONT["front/ — Preact + Vite<br/>alias fluxio, @fluxio/core, @fluxio/ui4<br/>preact épinglé"]
        DASH["dashboard/ — Preact + Vite<br/>mêmes alias, preact épinglé"]
        API3["api3/ — Fastify + Node<br/>alias tsconfig, esbuild et vitest"]
    end

    ROOTIDX -- "source directe" --> FRONT
    ROOTIDX -- "source directe" --> DASH
    ROOTIDX -- "source directe" --> API3
    UIIDX -- "source directe" --> FRONT
    UIIDX -- "source directe" --> DASH
    HOOK -- "useFlux, sous-chemins" --> SRC
```

### Cycle de travail recommandé

```mermaid
flowchart TD
    A["Modifier ou créer une fonction<br/>core/src/&lt;module&gt;/&lt;nom&gt;.ts"] --> B["Ajouter l'export à la main<br/>dans core/src/&lt;module&gt;/index.ts"]
    B --> D{"Le module est-il nouveau ?"}
    D -- oui --> E["Ajouter export * from './&lt;module&gt;'<br/>dans core/src/index.ts"]
    D -- non --> F["tsc --noEmit -p core<br/>11 erreurs attendues, aucune dans le code livré"]
    E --> F
    F --> G["api3 : npm run type-check filtré hors ui4<br/>20 erreurs attendues"]
    G --> H["Vérifier front/ et dashboard/<br/>sous WSL"]
    H --> I{"Compilent et s'affichent ?"}
    I -- non --> A
    I -- oui --> K["Commit dans le sous-module fluxio/"]
    K --> L["Commit de fitness-express<br/>avec la nouvelle référence de sous-module"]
```

Notes sur ces schémas :

- Le chemin passant par `tsup` et `dist/` n'est emprunté par **aucune** des trois applications du
  monorepo : elles lisent les `src/`. C'est pourquoi une erreur dans `fluxio/` casse
  immédiatement `front/`, `dashboard/` et `api3/`, sans étape de build intermédiaire.
- Le sous-module a son propre dépôt : un commit dans `fluxio/` **puis** un commit du monorepo
  sont deux opérations distinctes. Oublier la seconde laisse les applications sur l'ancienne
  référence.

## Pièges connus

- **`fluxio/` n'a pas de `node_modules`.** `tsc` sur `ui4/` (directement ou via `front/`,
  `dashboard/`, `api3/`) remonte des centaines d'erreurs « Cannot find module `preact` » /
  `lucide-preact`. C'est un artefact de résolution, pas une régression à corriger ici. `npx`
  depuis `fluxio/` télécharge les outils à la volée : utiliser ceux d'`api3` (voir plus haut).
- **`tsup.config.ts` à la racine de `fluxio/` est mort** : il déclare `entry: ['src/index.ts']`,
  un dossier qui n'existe pas. Les builds réels utilisent `core/tsup.config.ts` et
  `ui4/tsup.config.ts`. Ne pas tenter de le « réparer » : la racine n'est pas un paquet.
- **`index.generator.sh` échoue tel quel, et détruit les barrels de `ui4/`** quand on le force
  (voir la section Scripts).
- **La clé de `fluxStored` est globale** (registre `findFlux`) : deux `fluxStored` avec la même
  clé partagent une seule instance, et c'est le premier module évalué qui fixe le stockage et la
  valeur initiale. Choisir des clés uniques à l'échelle de l'application.
- **`fluxStored` se charge en asynchrone** : juste après sa création, `get()` renvoie
  `startValue`, pas la valeur stockée. Attendre avec `wait(...)` ou réagir avec `on(...)`.
- **Le barrel `core` a des effets de bord à l'import** (`router.ts`, `date.ts`) : en tenir compte
  avant d'importer `fluxio` dans un contexte sensible (worker, test, script Node).
- Les fichiers `core/test.flux.ts` et `tests/` ne sont **pas** exécutés par un runner : ne pas les
  considérer comme une couverture.
- `fluxio/` est un sous-module : vérifier `git submodule status` avant de conclure qu'une
  modification est perdue.
- `dashboard/.gitmodules` et `api3/.gitmodules` existent et déclarent un sous-module `fluxio`
  sous leur propre dossier, qui **n'existe pas**. Le seul vrai sous-module est `fluxio/` à la
  racine. Ne pas s'en servir pour initialiser quoi que ce soit.
