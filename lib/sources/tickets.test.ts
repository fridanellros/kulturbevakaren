import { isTicketSeller } from "./tickets";

describe("isTicketSeller", () => {
  it.each([
    "https://www.ticketmaster.se/event/happy-new-year/422302255?language=en-us",
    "https://www.ticketmaster.no/event/1466349979",
    "https://www.axs.com/se/events/123",
    "https://www.eventim.se/event/imminence",
    "https://www.tickster.com/sv/events/abc",
    "https://www.nortic.se/ticket/event/1",
    "https://ticketco.events/se/sv/e/x",
    "https://www.livenation.se/show/1",
  ])("knows %s as a ticket seller", (url) => {
    expect(isTicketSeller(url)).toBe(true);
  });

  it.each([
    "https://www.dramaten.se/repertoar/faglarna",
    "https://www.operan.se/forestallningar/notknapparen",
    "https://cirkus.se/sv/evenemang/",
    "https://notticketmaster.example/",
    "inte en länk",
  ])("does not take %s for a ticket seller", (url) => {
    expect(isTicketSeller(url)).toBe(false);
  });
});
