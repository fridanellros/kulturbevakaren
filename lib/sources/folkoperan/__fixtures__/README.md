# Folkoperan sample responses

Fetched 2026-12-29, trimmed to what the source uses. No descriptions or images: the source also asks for `content`, and only Falstaff in `productions.json` has one, made up ("Exempeltext …"), to test reading the text for the one-liner without putting the venue's texts in the repo.

- `kop-biljetter.html`: the rows (`li.c-event-list__item`) of the performance list on https://folkoperan.se/kop-biljetter/, without the rest of the page. Some rows appear twice, as on the real page.
- `productions.json`: four productions from `wp-json/wp/v2/fo_production?_fields=title,link`.
- `shows.json`: three Foajé shows and one performance page of Sommarnattens leende (whose production page should win) from `wp-json/wp/v2/fo_production_show?_fields=title,link`.
