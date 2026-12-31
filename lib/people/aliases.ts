import { nameText } from "@/lib/events/criteria";
import { aliasesTask, type LanguageModel } from "@/lib/llm/tasks";

/** Other spellings by followed name ("Joakim Berg": ["Jocke Berg"]). */
export type Aliases = Record<string, string[]>;

/** A spelling must be a whole name: not a first name or surname alone. */
const MIN_LETTERS = 4;

/**
 * Other spellings of each followed name, for matching: the known ones kept,
 * the model asked once for names it has not read (each kept even when it has
 * none, so it is not asked again). Without a model, or when it fails, a new
 * name gets no entry and is asked for at the next save.
 */
export async function readAliases(
  follows: string[],
  known: Aliases,
  model: LanguageModel | null,
): Promise<Aliases> {
  const result: Aliases = {};
  const unread: string[] = [];
  for (const name of follows) {
    if (known[name]) result[name] = known[name];
    else unread.push(name);
  }
  if (unread.length === 0 || !model) return result;
  try {
    const { value } = await model.ask(aliasesTask(unread));
    for (const name of unread) result[name] = sensible(name, value[name] ?? []);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    console.warn(`Reading other spellings failed: ${message}`);
  }
  return result;
}

/** Spellings that differ from the name, are whole names, and are each kept once. */
function sensible(name: string, also: string[]): string[] {
  const own = nameText(name);
  const parts = own.trim().split(" ");
  const seen = new Set([own]);
  const kept: string[] = [];
  for (const spelling of also.map((s) => s.trim())) {
    const text = nameText(spelling);
    const letters = text.replace(/\s/g, "").length;
    if (letters < MIN_LETTERS || seen.has(text)) continue;
    if (parts.length > 1 && parts.includes(text.trim())) continue;
    seen.add(text);
    kept.push(spelling);
  }
  return kept;
}

/**
 * The saved spellings the settings form still sends (as JSON): a person can
 * remove one, never add one. Without a readable answer, the saved ones.
 */
export function keptAliases(saved: Aliases, sent: string | undefined): Aliases {
  if (sent === undefined) return saved;
  let wanted: unknown;
  try {
    wanted = JSON.parse(sent);
  } catch {
    return saved;
  }
  if (typeof wanted !== "object" || wanted === null) return saved;
  const result: Aliases = {};
  for (const [name, spellings] of Object.entries(saved)) {
    const still = (wanted as Record<string, unknown>)[name];
    result[name] = Array.isArray(still)
      ? spellings.filter((s) => still.includes(s))
      : spellings;
  }
  return result;
}
