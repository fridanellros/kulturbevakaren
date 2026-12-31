/** Ticket shops: their pages sell tickets but say little about the event. */
const SELLERS =
  /(^|\.)(ticketmaster|axs|eventim|tickster|nortic|ticketco|livenation)\.[a-z]+$/;

/**
 * Whether a link goes to a ticket shop rather than a page about the event.
 * Such a link is only ever an event's ticket link, never its page link.
 */
export function isTicketSeller(url: string): boolean {
  try {
    return SELLERS.test(new URL(url).hostname);
  } catch {
    return false;
  }
}
