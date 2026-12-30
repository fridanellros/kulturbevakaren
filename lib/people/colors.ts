/**
 * Each person's colour from the mockup (navy, yellow, coral, light blue),
 * by id so it is the same on every screen. A class from app/globals.css.
 */
export function personTone(personId: number): string {
  return `tone-${(((personId - 1) % 4) + 4) % 4}`;
}
