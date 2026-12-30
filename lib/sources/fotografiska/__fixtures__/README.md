# Fotografiska sample responses

Fetched 2026-12-30 from https://stockholm.fotografiska.com and cut down to what the source reads:

- `utstallningar.html`, `events.html`: the lists `/sv/utstallningar` and `/sv/events`, reduced to their links to the pages below (and one other link the source must ignore).
- `exhibitions-*.html`, `events-*.html`: the pages of two exhibitions and three events, reduced to their JSON-LD. Images, offers and the museum's address are removed, and so are the descriptions: only Harder Better Faster Stronger has one, made up ("Exempeltext …"), to test reading the text for the one-liner without putting the museum's texts in the repo. New Year's Eve has no end date; December at Fotografiska ends on 31 December.
