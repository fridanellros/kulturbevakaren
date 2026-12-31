# Liljevalchs sample responses

`events.json`: a real answer from `https://liljevalchs.se/wp-json/tribe/events/v1/events?per_page=50&ends_after=2026-12-30&start_date=2025-01-01`, fetched 2026-12-30, trimmed to the fields the source uses. Images, venue details and descriptions are removed: only Sara-Vide Ericson, DRIFT has a description, made up ("Exempeltext …"), to test reading the text for the one-liner without putting the venue's texts in the repo.

It keeps what the parser must handle: entries in English under `/en/`, repeated guided tours and workshops (slugs ending `-5`, `-6` …), all-day entries, exhibitions that started months ago, an entry without a venue (an empty list), HTML entities in names, and "Fri entré på onsdagar", which is not an event.
