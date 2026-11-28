/**
 * search.ts - finds foods and dishes by name, in English, Telugu, Hindi or German words.
 *
 * How it works:
 *  1. "normalize" every text: lowercase, remove accents (kaese/käse both become "kase"), only letters + numbers.
 *  2. Split the search into words. Every word must appear in the item's name or one of its aliases.
 *  3. Give points: exact name > name starts with the search > word starts > word appears anywhere.
 *  4. Sort by points, then shorter names first (a plain "Rice" before "Rice flour").
 * Small simple plural handling: "rotis" also finds "roti", "eggs" finds "egg".
 */

/** Something that can be searched: a food or a dish. */
export interface Searchable {
  id: string;
  name: string;
  aliases: string[];
  brand?: string;
}

/**
 * Makes text easy to compare: "Käse (Gouda)" -> "kase gouda".
 * NFD splits "ä" into "a" + a dots mark; we then drop the marks.
 */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // the accent marks
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** A search word plus a version without a plural ending, so "rotis" matches "roti". */
function wordVariants(word: string): string[] {
  const variants = [word];
  if (word.length > 3 && word.endsWith("es")) variants.push(word.slice(0, -2));
  if (word.length > 2 && word.endsWith("s")) variants.push(word.slice(0, -1));
  return variants;
}

/** Points for how well one text matches the whole query. 0 = no match. */
function scoreText(text: string, query: string, queryWords: string[]): number {
  if (text === query) return 100;
  if (text.startsWith(query)) return 80;
  const textWords = text.split(" ");
  let points = 0;
  for (const qw of queryWords) {
    const variants = wordVariants(qw);
    const exactWord = textWords.some((tw) => variants.includes(tw));
    const wordStart = textWords.some((tw) => variants.some((v) => tw.startsWith(v)));
    const anywhere = variants.some((v) => text.includes(v));
    if (exactWord) points += 30;
    else if (wordStart) points += 20;
    else if (anywhere) points += 8;
    else return 0; // every search word has to be found
  }
  return points;
}

/** Best score of an item over its name, brand and aliases. Aliases count a bit less than the name. */
export function scoreItem(item: Searchable, rawQuery: string): number {
  const query = normalize(rawQuery);
  if (!query) return 0;
  const words = query.split(" ");
  let best = scoreText(normalize(item.name), query, words);
  if (item.brand) best = Math.max(best, scoreText(normalize(`${item.brand} ${item.name}`), query, words) - 1);
  for (const alias of item.aliases) {
    best = Math.max(best, scoreText(normalize(alias), query, words) - 2);
  }
  return best;
}

/** Returns the matching items, best first. */
export function searchItems<T extends Searchable>(items: T[], query: string, limit = 50): T[] {
  return items
    .map((item) => ({ item, score: scoreItem(item, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.item.name.length - b.item.name.length)
    .slice(0, limit)
    .map((r) => r.item);
}
