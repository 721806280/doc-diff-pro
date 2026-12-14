export type ClassNameToken = string | false | null | undefined;

/**
 * Joins stable semantic class names with their CSS-module hashed counterparts
 * so global overlay styles and E2E selectors keep matching alongside scoped rules.
 */
export function createModuleClass(styles: Readonly<Record<string, string>>) {
  return (...names: ClassNameToken[]): string =>
    names
      .filter((name): name is string => Boolean(name))
      .map((name) => (styles[name] ? `${name} ${styles[name]}` : name))
      .join(' ');
}
