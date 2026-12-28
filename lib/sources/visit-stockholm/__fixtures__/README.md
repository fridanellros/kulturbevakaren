# Visit Stockholm sample responses

Real responses from `https://api.visitstockholm.com/api/public-v1/events/`, fetched 2026-12-28. Tests use these files and never call the API.

Changes made: each file holds only a few events, picked to cover overlaps between queries and missing fields. `count`, `next`, `previous`, `total_pages` and `current_page` were adjusted to match, and `meta` was removed.

| File                | Query                         |
| ------------------- | ----------------------------- |
| theatre.json        | `?subcategory=theatre`        |
| opera-musicals.json | `?subcategory=opera-musicals` |
| music-page-1.json   | `?categories=music&page=1`    |
| music-page-2.json   | `?categories=music&page=2`    |
| exhibitions.json    | `?categories=exhibitions`     |

Source: Stockholm Business Region AB, [visitstockholm.com](https://www.visitstockholm.com). Licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Shortened as described above.
