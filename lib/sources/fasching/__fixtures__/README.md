# Fasching sample responses

Real responses from `https://www.fasching.se/wp-json/wp/v2/posts?lang=sv&_fields=id,date,link,title,meta.dates`, fetched 2026-12-29 and split into pages of three for the tests. Each `stage_post` is trimmed to `ID` and `post_title` (the full stage page is not needed). Facts only: no descriptions or images.

The samples keep the quirks the parser must handle: a time with extra seconds (`20:00:00:00`), HTML entities in titles, a post that is not a concert (`"dates": "0"`), and concerts that have already been.
