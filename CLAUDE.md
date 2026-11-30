# CLAUDE.md

Instructions pour travailler dans `fluxio/` — la **librairie partagée** du monorepo
`fitness-express`.

`fluxio/` est un **sous-module git** (dépôt propre : `https://github.com/baveg/fluxio.git`,
déclaré dans le `.gitmodules` de la racine). Il est consommé par trois applications du monorepo :

- `../front/` — SPA publique (Preact + Vite) ;
- `../dashboard/` — backoffice d'administration (Preact + Vite) ;
- `../api3/` — API v3 (Fastify + Node, TypeScript ESM).

## Ce que contient la librairie — et ce qu'elle **n'est pas**

fluxio est d'abord une **librairie de fonctions utilitaires TypeScript** (tableaux, objets,
chaînes, dates, couleurs, HTTP, DOM, stockage, logging). Elle contient **en plus** une petite
couche réactive maison (`Flux<T>` + `flux*`) et une bibliothèque de composants Preact (`ui4`).

Ce n'est **pas** un gestionnaire d'état concurrent de Redux/Zustand : `Flux<T>` est une cellule
réactive minimale (liste d'écouteurs, `get`/`set`, `on(...)`, `pipe`) d'environ 440 lignes.
Ne pas lui prêter des fonctionnalités qu'il n'a pas (pas de middleware, pas de devtools, pas de
sélecteurs mémoïsés génériques).

## Structure du dépôt

```
fluxio/
├── package.json          # workspace npm privé, agrège les scripts de build
├── package-lock.json
├── tsup.config.ts        # config tsup à la racine — inutilisée, il n'y a pas de src/ à la racine
├── index.generator.sh    # régénère les barrels index.ts
├── index.remover.sh      # supprime tous les barrels index.ts
├── vite-env.d.ts
├── .prettierrc
├── .gitignore
├── core/                 # @fluxio/core — utilitaires purs + Flux
├── ui4/                  # @fluxio/ui4 — composants et hooks Preact (DaisyUI 4)
└── tests/                # scripts de démonstration manuels, PAS un paquet npm
```

Il n'existe **que deux paquets npm** : `core` et `ui4` (`"workspaces": ["core", "ui4"]`). Le
dossier `tests/` n'est ni un paquet, ni un workspace, ni une suite de tests exécutable — voir la
section « Tests — état réel ».

À la racine de `fluxio/`, il n'y a **pas** de `tsconfig.json` : la configuration TypeScript vit
dans `core/tsconfig.json` et `ui4/tsconfig.json`.

## Paquets

### `core/` — `@fluxio/core`

- **Zéro dépendance d'exécution.** Fonctionne aussi bien dans un navigateur que sous Node/Deno.
- `package.json` :
  - `exports` : `"."` → `./src/index.ts` et `"./*"` → `./src/*.ts`. Les consommateurs résolvent
    donc **les sources**, pas `dist/`.
  - `main`/`module`/`types` pointent vers `dist/index.js|.mjs|.d.ts` — utile uniquement pour une
    publication npm externe.
  - scripts : `build` (`tsup`), `dev` (`tsup --watch`).
- `tsup.config.ts` : entrée `src/index.ts`, `esm` + `cjs`, `dts`, `clean`, `sourcemap`.
- `tsconfig.json` : cible ES2020, `module ESNext`, `moduleResolution: bundler`, `strict`,
  `jsx: react-jsx`, `jsxImportSource: preact`, `lib` ES2020 + DOM, `outDir: ./dist`.

### `ui4/` — `@fluxio/ui4`

- Composants et hooks **Preact** stylés avec les classes **DaisyUI 4** (la génération des classes
  est faite par Tailwind côté consommateur, voir plus bas).
- `peerDependencies` : `preact ^10.0.0`. `dependencies` : `@fluxio/core: "*"`.
- `exports` : `"."` → `./src/index.ts` **uniquement** — pas d'accès par sous-chemin depuis
  l'extérieur, il faut importer depuis le barrel.
- `tsup.config.ts` : comme `core`, plus `external: ['preact']`.
- `tsconfig.json` : comme `core`, mais `rootDir: ".."` et
  `paths: { "@fluxio/core/*": ["../core/src/*"] }`.

`ui4/src/index.ts` réexporte `./components`, `./hooks`, `./utils`.

## `core/src/` — une fonction par fichier, un barrel par module

`core/src/index.ts` réexporte les 18 modules thématiques (`export * from './<module>';`) puis
`./glb`. Chaque module a son propre `index.ts` qui réexporte ses fichiers un par un.

| Module | Rôle | Exemples représentatifs |
|---|---|---|
| `array/` | Opérations sur tableaux, avec index négatif/circulaire | `range`, `uniq`, `sortItems`, `normalizeIndex`, `moveIndex`, `setItem`, `sum` |
| `async/` | Contrôle du temps et de l'exécution asynchrone | `debounce`, `throttle`, `sleep`, `defer`, `retry`, `withRetry`, `withTimeout`, `withCache`, `parallel`, `onInterval`, `onTimeout`, `combineOffs` |
| `cast/` | Conversions tolérantes (ne jettent pas) | `toNumber`, `toBoolean`, `toDate`, `toArray`, `toString`, `toError`, `toDictionary`, `toVoid` |
| `check/` | Gardes de type et assertions | `isString`, `isArray`, `isDictionaryOf`, `isUuid`, `isBetween`, `isEmpty`, `isType`, `must` (`mustExist`) |
| `color/` | Conversions et manipulations de couleurs | `toRgb`, `toHsl`, `toHexColor`, `addRgb`, `setHsl`, `mixcolor`, `invertColor`, `isLight`, `stringToColor` |
| `date/` | Dates et durées (fichier unique `date.ts`) | `SECOND`, `MINUTE`, `getISOWeek`, `addWeek`, `startOfWeek`, `diffInDays`, `serverDate`, `formatDuration` |
| `env/` | Détection d'environnement (fichier unique `env.ts`) | `envString`, `envInt`, `envBoolean` |
| `error/` | Classes d'erreurs et arrêt contrôlé | `Err`, `die`, `NotImplemented`, `TimeoutError`, `TypeError` |
| `flux/` | **Cœur réactif** | `Flux`, `flux`, `pipe`, `isFlux`, `fluxStored`, `fluxCombine`, `fluxDictionary`, `fluxEvent`, `fluxProp`, `fluxTimer`, `fluxUnion`, `fluxUndefined`, `findFlux` |
| `html/` | Helpers DOM et CSS-in-JS | `cls`, `createEl`, `setEl`, `onEvent`, `stopEvent`, `getElBounds`, `getInputValue`, `clipboard`, `overlay`, `Css` (`css.ts`), `style`, `responsive`, `browser` |
| `logger/` | Logger à tags | `logger('tag')` (classe `Logger`), `setLog` |
| `number/` | Nombres et vecteurs | `clamp`, `round`, `floor`, `rand`, `min`, `max`, `bit`, `distance`, `VECTOR2_ZERO`/`VECTOR4_ZERO` (`vector.ts`) |
| `object/` | Objets et dictionnaires | `getPath`, `merge`, `deepClone`, `deepForEach`, `deepReplace`, `getChanges`, `isDeepEqual`, `getEntries`, `fromEntries`, `ioc`, `singleton`, `topCamelCase`/`deepCamelCase`/`snakeCase` |
| `req/` | **Client HTTP maison** (fetch + XHR, retry, cache, formData) | `req`, `reqFetch`, `reqXHR`, `reqBlob`, `reqCache`, `formData`, `ReqError`, `reqError` |
| `storage/` | Accès stockage avec repli mémoire | `getStorage`, `jsonStorage`, `clearBrowser`, `reloadBrowser` |
| `string/` | Chaînes et encodages | `tr`, `setTemplate`, `isSearched`, `cleanSearch`, `humanize`, `truncate`, `kebabCase`/`snakeCase`, `uuid`, `sha256`, `base64Url`, `jsonParse`/`jsonStringify`, `pad`, `removeAccents` |
| `types/` | Types partagés (aucun code exécutable) | `Dictionary`, `Vector`, `Comp`-adjacents (`Callback`, `Listener`, `NextState`, `Unsubscribe`, `Writable`, `Check`, `Bit`, `Eq`, `Item`, `ListType`) |
| `url/` | URL, paramètres et routage | `pathJoin`, `createUrl`, `getUrlParams`, `setUrlParams`, `urlParams$`, `urlSegments$`, `navTo`, `getExt`, `isOnLine$` |
| `glb.ts` | Global cross-plateforme | `glb`, `G` (référence `globalThis`/`window`/`global`) |

### `core/src/flux/` en détail

`Flux.ts` définit `class Flux<T>` : `get()`, `set(next, force?)`, `on(listener)`, `onListeners`,
`getError()`/`setError()`, `getter()`/`setter()`, `toJSON()`/`toString()`, et `isEqual` (`===`).
`set` accepte une fonction de mise à jour et **n'émet rien si la valeur est identique**, sauf
`force`. `Pipe` (même fichier) relie deux flux en mode pull ou push.

`fluxStored` persiste sur `getStorage()` (IndexedDB par défaut) ou sur
`jsonStorage('<clé>')` (localStorage) — c'est ce que `front/` et `dashboard/` utilisent pour
`auth$`.

## `ui4/src/`

- `components/` — `Accordion`, `Anim`, `BackButton`, `Button`, `Calendar`, `Carrousel`,
  `DataTable`, `ErrorToast`, `Field`, `Form`, `Grid`, `Iframe`, `Img`, `Loading`, `Modal`,
  `PanZoom`, `Portal` (`openPortal`), `Progress`, `TabPanel`, `Toast` (`showToast`), `Tooltip`,
  `Tr`, `UploadButton`, `Window`, plus `types`.
- `hooks/` — `useFlux` (+ `useFluxState`, `useFluxItem`, `useFluxMemo`), `useAsync`,
  `useAsyncEffect`, `usePromise`, `useInterval`, `useTimeout`, `useConstant`, `useCss`, `useOver`,
  `useIsVisible`, `useSingleton`, `useTr`, `useAnimState`.
- `utils/` — `comp`, `getLangIcon`.

Les imports internes de `ui4` ciblent des **sous-chemins explicites** de `@fluxio/core`
(`@fluxio/core/html/cls`, `@fluxio/core/flux/Flux`, …) plutôt que le barrel, pour garder un
graphe de dépendances lisible.

## Comment les consommateurs importent fluxio

**Aucun des trois consommateurs ne déclare `fluxio` dans ses `dependencies`.** Ils résolvent les
**sources** via des alias, jamais via npm, et `fluxio/` n'a **pas de `node_modules` à lui** :
c'est la cause structurelle des erreurs de résolution de `preact`/`lucide-preact` quand on
type-check depuis les applications.

| Consommateur | Alias `fluxio` / `@fluxio/core` | Alias `@fluxio/ui4` | Autre |
|---|---|---|---|
| `front/` | `../fluxio/core/src` (tsconfig `paths`) | `../fluxio/ui4/src` | `vite.config.ts` : `optimizeDeps.exclude` sur `fluxio`, `@fluxio/core`, `@fluxio/ui4`, et `server.fs.allow: ['..']` |
| `dashboard/` | `../fluxio/core/src` (`paths` + `resolve.alias`) | `../fluxio/ui4/src` | `resolve.alias` épingle `preact`, `preact/jsx-dev-runtime` et `lucide-preact` sur `dashboard/node_modules` |
| `api3/` | `../fluxio/core/src` (`paths` + alias esbuild) | non utilisé | `tsconfig.json` inclut `../fluxio/**/*` dans le type-check |

`api3` n'utilise que `core`. Le nom `fluxio` (sans scope) et `@fluxio/core` sont **deux alias
équivalents** vers les mêmes sources : `dashboard/` importe `from 'fluxio'`, `api3/` importe
`from '@fluxio/core'`, `front/` utilise les deux. Respecter le style déjà en place dans le
fichier que vous modifiez plutôt que de mélanger les deux dans un même fichier.

Conséquences pratiques :

- **Modifier `fluxio/` modifie instantanément les trois applications.** Il n'y a pas d'étape de
  build intermédiaire en développement.
- `dist/` (produit par `npm run build`) n'est lu par personne dans le monorepo. Il ne sert qu'à
  une publication npm externe.
- Les classes DaisyUI écrites dans `ui4/` ne sont générées que si le `content` du
  `tailwind.config.js` du consommateur inclut `../fluxio/ui4/src/**/*` — c'est le cas dans
  `front/` et `dashboard/`. Ne pas retirer cette ligne.

## Scripts

Depuis `fluxio/` :

```bash
npm run build        # npm run build --workspaces → tsup dans core/ puis ui4/
npm run build:core   # npm run build -w @fluxio/core
npm run build:ui4    # npm run build -w @fluxio/ui4
```

Par paquet (`cd core` ou `cd ui4`) : `npm run dev` lance `tsup --watch`.

Il n'y a **aucun script `test`, `lint` ni `type-check`** dans `fluxio/`.

### `index.generator.sh` et `index.remover.sh`

Les deux scripts opèrent sur `$(dirname "$0")/src` — donc ils ne sont valides **que depuis la
racine d'un paquet**, pas depuis la racine de `fluxio/` (qui n'a pas de `src/` : lancer le
générateur à la racine échoue avec `Error: src directory not found`).

```bash
cd fluxio/core && bash ../index.generator.sh    # régénère core/src/**/index.ts
cd fluxio/ui4  && bash ../index.generator.sh    # régénère ui4/src/**/index.ts
```

`index.generator.sh` parcourt le dossier récursivement et, pour chaque dossier, **réécrit**
`index.ts` de zéro : une ligne `export * from './<nom>';` par fichier `.ts` (en ignorant
`index.ts` et `*.spec.ts`), puis une ligne `export * from './<sous-dossier>';` par sous-dossier,
et récursive. Le fichier commence par une ligne vide.

> ⚠️ **Le générateur écrase les barrels existants.** Toute ligne commentée, tout export nommé
> sur mesure ou tout ordre voulu est perdu. Vérifier `git diff` après exécution. Exemple réel :
> `ui4/src/components/index.ts` contient une ligne commentée (`// export * from './fields';`)
> qui disparaît si on relance le script.

`index.remover.sh` liste tous les `index.ts` trouvés sous `src/` puis demande confirmation
(`y/N`) avant de les supprimer. Il ne les régénère pas : c'est un outil de remise à zéro, pas
une étape du cycle de travail.

## Tests — état réel

Il n'existe **pas** d'infrastructure de test fonctionnelle dans `fluxio/` :

- `vitest ^4.0.18` est déclaré dans les `devDependencies` de la racine, mais il n'y a **ni
  script `test`, ni fichier de configuration vitest**.
- Un seul fichier est un vrai spec Vitest : `core/src/string/sha256.spec.ts` (`describe`/`it`/
  `expect`/`vi`, vecteurs NIST + cas UTF-8, plus un test du repli JS quand `crypto.subtle` est
  absent). Il se lance à la main :
  `cd fluxio && npx vitest run core/src/string/sha256.spec.ts`.
- Les autres fichiers de vérification sont des **scripts Node autonomes**, basés sur
  `node:assert` et non ramassés par un runner :
  - `core/test.flux.ts` — vérifie `fluxProp` puis fait un micro-benchmark pull vs push. Ses
    imports relatifs (`./Flux`, `./fluxProp`) ne correspondent pas à son emplacement à la racine
    de `core/` : il ne s'exécute pas tel quel.
  - `tests/test.ts` et `tests/LogTable.ts` — démonstration manuelle de `fluxTimer` avec
    `.scan()`/`.throttle()`/`.map()` et un tableau de log ; imports en `../src/...` qui ne
    pointent pas vers `core/src/` depuis `tests/`.
- Conclusion : ne pas présenter `tests/` comme une suite de tests. En pratique, la vérification
  d'une modification de `fluxio/` se fait **dans les consommateurs** (`front/`, `dashboard/`,
  `api3/`), pas ici.
- Le type-check se fait au cas par cas : `cd fluxio/core && npx tsc --noEmit` (idem pour
  `ui4/`), en sachant que `ui4/` ne trouvera pas `preact` faute de `node_modules`.

## Conventions

- **Une fonction ou une classe par fichier**, nom de fichier = nom de l'export. Fonctions en
  `camelCase`, classes et types en `PascalCase`.
- `core/` reste **sans dépendance d'exécution**. Les seuls effets de bord tolérés sont ceux
  inhérents au domaine (`html/` touche le DOM, `storage/` le stockage, `req/` le réseau,
  `flux/` les abonnements). Partout ailleurs : fonctions pures, retour de nouvelles valeurs,
  pas de mutation des arguments.
- Les **imports dans `ui4/` ciblent les sous-chemins** de `@fluxio/core` et non le barrel.
- Ajouter un utilitaire :
  1. créer `core/src/<module>/<nom>.ts` avec un `export` nommé ;
  2. ajouter `export * from './<nom>';` dans `core/src/<module>/index.ts` — ou relancer
     `index.generator.sh` depuis `core/` puis **relire le diff** ;
  3. si le module est nouveau, ajouter `export * from './<module>';` dans `core/src/index.ts`
     (le générateur le fait, mais il réécrit aussi `core/src/index.ts` : vérifier) ;
  4. vérifier l'impact côté `front/`, `dashboard/` et `api3/` avant de committer.
- Ajouter un composant ou un hook : nouveau fichier dans `ui4/src/components/` (ou `hooks/`),
  export dans le barrel du dossier. Prévoir la classe DaisyUI correspondante : le style est
  généré par le Tailwind du consommateur.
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
        MODIDX["core/src/&lt;module&gt;/index.ts<br/>barrel du module"]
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

    GEN["index.generator.sh<br/>régénère les barrels"]
    TSUP["tsup<br/>npm run build"]
    DIST["core/dist et ui4/dist<br/>esm + cjs + d.ts"]
    NPM["publication npm externe"]

    MODIDX -. "écrit par" .-> GEN
    UIIDX -. "écrit par" .-> GEN
    ROOTIDX --> TSUP
    UIIDX --> TSUP
    TSUP --> DIST
    DIST -. "seul usage de dist" .-> NPM

    subgraph CONSUMERS["Consommateurs — import des sources par alias"]
        direction TB
        FRONT["front/ — Preact + Vite<br/>alias fluxio et @fluxio/core vers ../fluxio/core/src"]
        DASH["dashboard/ — Preact + Vite<br/>mêmes alias plus preact épinglé"]
        API3["api3/ — Fastify + Node<br/>alias via tsconfig et esbuild"]
    end

    ROOTIDX -- "source directe" --> FRONT
    ROOTIDX -- "source directe" --> DASH
    ROOTIDX -- "source directe" --> API3
    UIIDX -- "source directe" --> FRONT
    UIIDX -- "source directe" --> DASH
    HOOK -- "useFlux" --> ROOTIDX
```

### Cycle de travail recommandé

```mermaid
flowchart TD
    A["Modifier ou créer une fonction<br/>core/src/&lt;module&gt;/&lt;nom&gt;.ts"] --> B["cd fluxio/core<br/>bash ../index.generator.sh"]
    B --> C["git diff : vérifier que le générateur<br/>n'a pas écrasé un barrel sur mesure"]
    C --> D{"Le module est-il nouveau ?"}
    D -- oui --> E["Vérifier export * from './&lt;module&gt;'<br/>dans core/src/index.ts"]
    D -- non --> F["Vérifier types :<br/>npx tsc --noEmit dans le paquet"]
    E --> F
    F --> G["Lancer le seul spec Vitest :<br/>npx vitest run core/src/string/sha256.spec.ts"]
    G --> H["Vérifier les 3 consommateurs :<br/>front/ dashboard/ api3/"]
    H --> I{"front/ et dashboard/<br/>compilent et s'affichent ?"}
    I -- non --> A
    I -- oui --> J["api3/ : npm run type-check"]
    J --> K["Commit dans le sous-module fluxio/<br/>puis mise à jour du pointeur dans le monorepo"]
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

- **`fluxio/` n'a pas de `node_modules`.** Depuis `front/` ou `dashboard/`, `tsc --noEmit`
  remonte des dizaines d'erreurs « Cannot find module `preact` » / `lucide-preact` provenant des
  sources de `ui4/`. C'est un artefact de résolution, pas une régression à corriger ici.
- **`tsup.config.ts` à la racine de `fluxio/` est mort** : il déclare `entry: ['src/index.ts']`,
  un dossier qui n'existe pas. Les builds réels utilisent `core/tsup.config.ts` et
  `ui4/tsup.config.ts`. Ne pas tenter de le « réparer » : la racine n'est pas un paquet.
- **`index.generator.sh` écrase les barrels** (voir la section Scripts). Il réordonne aussi les
  exports selon l'ordre alphabétique du système de fichiers.
- Les fichiers `core/test.*` et les scripts de test éventuels ne sont **pas** exécutés par un
  runner : ne pas les considérer comme une couverture.
- `fluxio/` est un sous-module : vérifier `git submodule status` avant de conclure qu'une
  modification est perdue.
- `dashboard/.gitmodules` et `api3/.gitmodules` existent et déclarent un sous-module `fluxio`
  sous leur propre dossier, qui **n'existe pas**. Le seul vrai sous-module est `fluxio/` à la
  racine. Ne pas s'en servir pour initialiser quoi que ce soit.
