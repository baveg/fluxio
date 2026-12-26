// Objet simple, sans import de `vitest/config` : fluxio n'a pas de node_modules, vitest est celui d'api3
export default {
  test: {
    include: ['src/**/*.spec.ts'],
    // Barrel racine chargé en premier, comme dans les applications : async, date, flux, storage et string
    // s'importent en cycle, et démarrer par l'un d'eux échoue (« getStorage is not a function »)
    setupFiles: ['src/index.ts'],
    // Les helpers de date travaillent en heure locale : fuseau fixe pour des résultats reproductibles
    env: { TZ: 'Europe/Paris' },
    // Logs affichés seulement pour les tests en échec
    silent: 'passed-only',
    unstubGlobals: true,
    unstubEnvs: true,
    restoreMocks: true,
  },
};
