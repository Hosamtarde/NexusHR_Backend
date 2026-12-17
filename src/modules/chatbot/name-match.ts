/**
 * Names are stored in English letters, but people ask in Arabic and the model
 * spells them its own way (Ahmad, Ahmed). Both sides are reduced to their
 * consonants, which stay the same across the spellings.
 */
const ARABIC_CONSONANTS: Record<string, string> = {
  '\u0628': 'b',
  '\u062A': 't',
  '\u062B': 't',
  '\u062C': 'j',
  '\u062D': 'h',
  '\u062E': 'k',
  '\u062F': 'd',
  '\u0630': 'd',
  '\u0631': 'r',
  '\u0632': 'z',
  '\u0633': 's',
  '\u0634': 's',
  '\u0635': 's',
  '\u0636': 'd',
  '\u0637': 't',
  '\u0638': 'z',
  '\u063A': 'g',
  '\u0641': 'f',
  '\u0642': 'k',
  '\u0643': 'k',
  '\u0644': 'l',
  '\u0645': 'm',
  '\u0646': 'n',
  '\u0647': 'h',
};

function consonants(word: string): string {
  return word
    .toLowerCase()
    .replace(/[\u0600-\u06FF]/g, (letter) => ARABIC_CONSONANTS[letter] ?? '')
    .replace(/([kstdg])h/g, '$1')
    .replace(/[qc]/g, 'k')
    .replace(/p/g, 'b')
    .replace(/v/g, 'f')
    .replace(/[^b-df-hj-np-tvxz]/g, '')
    .replace(/(.)\1+/g, '$1')
    .replace(/(?<=.)h$/, '');
}

const words = (text: string) => text.split(/[\s-]+/).filter(Boolean);

function soundsLike(asked: string, name: string): boolean {
  const known = words(name).map(consonants);
  const wanted = words(asked).map(consonants);
  return (
    wanted.length > 0 &&
    wanted.every((word) => word !== '' && known.includes(word))
  );
}

/**
 * The rows whose name matches. `asked` may hold several names separated by
 * commas. A name that is written exactly wins over one that only sounds alike.
 */
export function matchNames<T>(
  rows: T[],
  nameOf: (row: T) => string,
  asked: string,
): T[] {
  const found = new Set<T>();
  for (const part of asked.split(/[,;\u060C]/)) {
    const name = part.trim().toLowerCase();
    if (!name) continue;
    const exact = rows.filter((row) =>
      nameOf(row).toLowerCase().includes(name),
    );
    const matches = exact.length
      ? exact
      : rows.filter((row) => soundsLike(name, nameOf(row)));
    matches.forEach((row) => found.add(row));
  }
  return rows.filter((row) => found.has(row));
}
