# Kulturhuset i Ytterjärna sample response

`evenemang.html`: https://kulturhuset.nu/evenemang/, fetched 2026-12-30, trimmed to its list of events (an `<article>` each, with a title, a link, a date such as "torsdag 7/1 2027 kl 12:12" and the categories in its class). Images and the rest of the page are left out. The list shows no texts, so there is nothing to replace.

It keeps what the parser must handle: HTML entities in titles (`&#8211;`, `&#038;`), a series with the same title on several days (the 12:12 lunch concerts), and events with more than one category (new circus with music).
