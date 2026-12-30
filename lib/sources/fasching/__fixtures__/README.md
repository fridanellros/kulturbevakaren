# Fasching sample responses

Real responses from `https://www.fasching.se/wp-json/wp/v2/posts?lang=sv&_fields=id,date,link,title,meta.dates`, fetched 2026-12-29 and split into pages of three for the tests. Each `stage_post` is trimmed to `ID` and `post_title` (the full stage page is not needed). No descriptions or images: the source now also asks for `excerpt,content`, and only the post Tilde Schweitzer Big Band has them, made up ("Exempeltext …"), to test reading the text for the one-liner without putting the venue's texts in the repo.

The samples keep the quirks the parser must handle: a time with extra seconds (`20:00:00:00`), HTML entities in titles, a post that is not a concert (`"dates": "0"`), and concerts that have already been.
