export type DictMode = 'define' | 'translate';

/** A signed-in single word gets a rich definition; everything else is translated. */
export function decideMode(text: string, signedIn: boolean): DictMode {
  const trimmed = text.trim();
  const isSingleWord = trimmed.length > 0 && trimmed.length <= 100 && !/\s/.test(trimmed);
  return signedIn && isSingleWord ? 'define' : 'translate';
}
