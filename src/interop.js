/**
 * The main export of a Forge package. These packages are CommonJS and this app is an ES module, so
 * a default import arrives as the whole module with the real export under `default`.
 */
export const defaultExport = (imported) => imported.default ?? imported;
