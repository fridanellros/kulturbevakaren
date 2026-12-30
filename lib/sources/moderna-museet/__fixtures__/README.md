# Moderna Museet sample responses

Real answers from `https://www.modernamuseet.se/wp-json/wp/v2/`, fetched 2026-12-30 with the fields the source asks for, and cut down to the entries the tests need. Excerpts and contents are emptied: only Remedios Varo (exhibition) and the poetry evening (program) have a text, made up ("Exempeltext …"), to test reading the text for the one-liner without putting the museum's texts in the repo.

- `exhibitions.json` (`exhibition`): dated exhibitions in Stockholm, one that has ended (Brassaï), one without dates (Aage Gaup), a page within an exhibition (Text av curator), and one each in English and in Malmö.
- `program.json` (`event`): a guided tour with an exhibition's title (Remedios Varo), the guided tours of the undated Aage Gaup, a film, a single date, free admission on Fridays (not an event), an item without a date, one that has been, and one each in English and in Malmö.
- `calendar-filters.json` (`moderna_calendar_filter`): the filters those items use.
