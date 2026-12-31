import { makeEvent } from "@/test/factories";
import {
  criteriaFingerprint,
  defaultProfile,
  matchesCriteria,
  matchReasons,
  type SearchCriteria,
  wantedTypes,
} from "./criteria";

const nothing: SearchCriteria = {
  follows: [],
  interests: [],
  from: "2027-01-10",
};

const balett: SearchCriteria = {
  ...nothing,
  interests: [{ label: "balett", types: ["dance"], words: ["balett"] }],
};

describe("defaultProfile", () => {
  it("follows Nils Landgren, likes children's theatre and ballet, and starts today in Stockholm", () => {
    // 23:30 UTC is already the next day in Stockholm.
    const profile = defaultProfile(new Date("2026-12-29T23:30:00Z"));

    expect(profile.follows).toEqual(["Nils Landgren"]);
    expect(profile.interests.map((interest) => interest.label)).toEqual([
      "barnteater",
      "balett",
    ]);
    expect(profile.from).toBe("2026-12-30");
  });

  it("finds children's theatre by family words, not only the word barnteater", () => {
    const profile = defaultProfile(new Date("2027-01-01T12:00:00Z"));

    expect(
      matchesCriteria(
        makeEvent({
          title: "Mamma Mu och Kråkans jul – familjeteater",
          types: ["theatre"],
        }),
        profile,
      ),
    ).toBe(true);
    expect(
      matchesCriteria(
        makeEvent({
          title: "Hamlet",
          description: "Ett drama.",
          types: ["theatre"],
        }),
        profile,
      ),
    ).toBe(false);
  });
});

describe("matchesCriteria", () => {
  it("matches a followed name in the title whatever the type, ignoring case", () => {
    const followed = { ...nothing, follows: ["Nils Landgren"] };

    expect(
      matchesCriteria(
        makeEvent({
          title: "NILS LANDGREN Funk Unit",
          types: ["concert"],
        }),
        followed,
      ),
    ).toBe(true);
    expect(
      matchesCriteria(
        makeEvent({
          title: "Funk Unit",
          description: "Med Nils Landgren.",
          types: ["concert"],
        }),
        followed,
      ),
    ).toBe(false);
  });

  it("matches an interest when the event has its type and one of its words in the title or text", () => {
    expect(
      matchesCriteria(
        makeEvent({
          title: "Svansjön",
          description: "Klassisk balett.",
          types: ["dance"],
        }),
        balett,
      ),
    ).toBe(true);
    expect(
      matchesCriteria(
        makeEvent({
          title: "Nötknäpparen med Kungliga Baletten",
          description: "",
          types: ["dance", "concert"],
        }),
        balett,
      ),
    ).toBe(true);
  });

  it("does not match an interest's words in an event of another type", () => {
    expect(
      matchesCriteria(
        makeEvent({ title: "Balettmusik", types: ["concert"] }),
        balett,
      ),
    ).toBe(false);
  });

  it("does not match an event of the interest's type without its words", () => {
    expect(
      matchesCriteria(
        makeEvent({
          title: "Breakdance",
          description: "Gatudans.",
          types: ["dance"],
        }),
        balett,
      ),
    ).toBe(false);
  });

  it("matches every event of the types when the interest has no words", () => {
    const anyFilm = {
      ...nothing,
      interests: [{ label: "film", types: ["film" as const], words: [] }],
    };

    expect(matchesCriteria(makeEvent({ types: ["film"] }), anyFilm)).toBe(true);
  });

  it("matches nothing when nothing is followed and there are no interests", () => {
    expect(matchesCriteria(makeEvent(), nothing)).toBe(false);
  });

  it("matches an event that ends on the first wanted day, not one that ended before", () => {
    const anyTheatre = {
      ...nothing,
      interests: [{ label: "teater", types: ["theatre" as const], words: [] }],
    };

    expect(
      matchesCriteria(makeEvent({ endDate: "2027-01-10" }), anyTheatre),
    ).toBe(true);
    expect(
      matchesCriteria(makeEvent({ endDate: "2027-01-09" }), anyTheatre),
    ).toBe(false);
  });
});

describe("wantedTypes", () => {
  it("is every type of the interests, once each", () => {
    const criteria: SearchCriteria = {
      ...nothing,
      interests: [
        { label: "a", types: ["dance", "opera"], words: [] },
        { label: "b", types: ["opera"], words: [] },
      ],
    };

    expect(wantedTypes(criteria)).toEqual(["dance", "opera"]);
  });
});

describe("criteriaFingerprint", () => {
  it("is the same for the same search, whatever the from date", () => {
    expect(criteriaFingerprint({ ...balett, from: "2027-01-10" })).toBe(
      criteriaFingerprint({ ...balett, from: "2027-03-01" }),
    );
  });

  it("changes when what is followed or wanted changes", () => {
    const base = criteriaFingerprint(balett);

    expect(
      criteriaFingerprint({ ...balett, follows: ["Nils Landgren"] }),
    ).not.toBe(base);
    expect(
      criteriaFingerprint({
        ...balett,
        interests: [
          { label: "balett", types: ["dance"], words: ["balett", "dans"] },
        ],
      }),
    ).not.toBe(base);
  });

  it("is a short hex string", () => {
    expect(criteriaFingerprint(balett)).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("matchReasons", () => {
  const criteria: SearchCriteria = {
    ...nothing,
    follows: ["Nils Landgren"],
    interests: [
      { label: "balett", types: ["dance"], words: ["balett"] },
      { label: "dans", types: ["dance"], words: [] },
    ],
  };

  it("names every followed name and interest the event matches", () => {
    expect(
      matchReasons(
        makeEvent({ title: "Nils Landgren dansar balett", types: ["dance"] }),
        criteria,
      ),
    ).toEqual([
      { kind: "follows", label: "Nils Landgren" },
      { kind: "interest", label: "balett" },
      { kind: "interest", label: "dans" },
    ]);
  });

  it("gives no reasons for an event that does not match or has ended", () => {
    expect(
      matchReasons(
        makeEvent({ title: "En pjäs", types: ["theatre"] }),
        criteria,
      ),
    ).toEqual([]);
    expect(
      matchReasons(
        makeEvent({ title: "Nils Landgren", endDate: "2027-01-09" }),
        criteria,
      ),
    ).toEqual([]);
  });
});

describe("matchReasons: avoids", () => {
  const criteria: SearchCriteria = {
    ...nothing,
    follows: ["Nils Landgren"],
    interests: [{ label: "teater", types: ["theatre"], words: [] }],
    avoid: ["skräck"],
  };

  it("does not match an interest when the title or text has an avoided word, ignoring case", () => {
    expect(
      matchReasons(
        makeEvent({ title: "Skräckkväll", types: ["theatre"] }),
        criteria,
      ),
    ).toEqual([]);
    expect(
      matchReasons(
        makeEvent({
          title: "En pjäs",
          description: "En riktig SKRÄCK-pjäs",
          types: ["theatre"],
        }),
        criteria,
      ),
    ).toEqual([]);
  });

  it("still matches what the person follows: that was asked for by name", () => {
    expect(
      matchReasons(
        makeEvent({ title: "Nils Landgren: skräckjazz", types: ["concert"] }),
        criteria,
      ),
    ).toEqual([{ kind: "follows", label: "Nils Landgren" }]);
  });
});

describe("matchReasons with an age limit", () => {
  const liv: SearchCriteria = {
    ...nothing,
    follows: ["Laleh"],
    interests: [{ label: "konserter", types: ["concert"], words: [] }],
    birthYear: 2016,
  };
  const concert = (minAge: number | null, startDate = "2027-03-01") =>
    makeEvent({
      title: "Laleh",
      types: ["concert"],
      startDate,
      endDate: startDate,
      minAge,
    });

  it("shows a followed artist's event to someone too young, marked with the limit, but no interest match", () => {
    expect(matchReasons(concert(18), liv)).toEqual([
      { kind: "follows", label: "Laleh", ageLimit: 18 },
    ]);
  });

  it("matches as usual when the person is old enough on the day, or the limit or birth year is unknown", () => {
    const both = [
      { kind: "follows", label: "Laleh" },
      { kind: "interest", label: "konserter" },
    ];
    // Born 2016: 11 in 2027.
    expect(matchReasons(concert(11), liv)).toEqual(both);
    expect(matchReasons(concert(null), liv)).toEqual(both);
    expect(matchReasons(concert(18), { ...liv, birthYear: undefined })).toEqual(
      both,
    );
  });

  it("counts the age from the first day searched, for something already running", () => {
    const running = makeEvent({
      title: "Laleh",
      types: ["concert"],
      startDate: "2026-01-01",
      endDate: "2029-12-31",
      minAge: 12,
    });

    expect(matchReasons(running, { ...liv, from: "2028-06-01" })).toHaveLength(
      2,
    );
    expect(matchReasons(running, { ...liv, from: "2027-06-01" })).toEqual([
      { kind: "follows", label: "Laleh", ageLimit: 12 },
    ]);
  });
});

describe("matchReasons with a region", () => {
  const nickCave: SearchCriteria = {
    ...nothing,
    follows: ["Nick Cave"],
    interests: [{ label: "konsert", types: ["concert"], words: [] }],
    region: "stockholm",
  };
  const inMalmo = makeEvent({
    title: "Nick Cave & The Bad Seeds",
    types: ["concert"],
    city: "Malmö",
    region: "sverige",
    startDate: "2027-03-01",
    endDate: "2027-03-01",
  });

  it("matches nothing outside the person's region, unless they want their follows from elsewhere too", () => {
    expect(matchReasons(inMalmo, nickCave)).toEqual([]);
    expect(matchReasons(inMalmo, { ...nickCave, elsewhere: true })).toEqual([
      { kind: "follows", label: "Nick Cave", elsewhere: "Malmö" },
    ]);
  });

  it("takes the other home region as elsewhere: Stockholm for someone in Göteborg", () => {
    const inStockholm = { ...inMalmo, city: null, region: "stockholm" };
    const inGoteborg = { ...nickCave, region: "goteborg" };

    expect(matchReasons(inStockholm, inGoteborg)).toEqual([]);
    expect(
      matchReasons(inStockholm, { ...inGoteborg, elsewhere: true }),
    ).toEqual([
      { kind: "follows", label: "Nick Cave", elsewhere: "Stor-Stockholm" },
    ]);
  });

  it("names the region, as a place, when the city is not known", () => {
    expect(
      matchReasons(
        { ...inMalmo, city: null },
        { ...nickCave, elsewhere: true },
      ),
    ).toEqual([{ kind: "follows", label: "Nick Cave", elsewhere: "Sverige" }]);
  });

  it("matches as before inside the region, and where the region is not known", () => {
    expect(
      matchReasons({ ...inMalmo, region: "stockholm" }, nickCave),
    ).toHaveLength(2);
    expect(matchReasons({ ...inMalmo, region: null }, nickCave)).toHaveLength(
      2,
    );
    // A search without a region (everyone's, for the sources) takes everything.
    expect(
      matchReasons(inMalmo, { ...nickCave, region: undefined }),
    ).toHaveLength(2);
  });
});

describe("matchReasons: other spellings of a follow", () => {
  const berg: SearchCriteria = {
    ...nothing,
    follows: ["Joakim Berg"],
    aliases: { "Joakim Berg": ["Jocke Berg"] },
  };

  it("matches another way the name is written, under the name followed", () => {
    expect(
      matchReasons(makeEvent({ title: "Jocke Berg – solo" }), berg),
    ).toEqual([{ kind: "follows", label: "Joakim Berg" }]);
  });

  it("matches without accents, hyphens or extra spaces", () => {
    const winnerback = { ...nothing, follows: ["Winnerback"] };
    expect(
      matchesCriteria(makeEvent({ title: "LARS WINNERBÄCK" }), winnerback),
    ).toBe(true);
    const jay = { ...nothing, follows: ["Jay-Jay Johanson"] };
    expect(
      matchesCriteria(makeEvent({ title: "Jay Jay  Johanson live" }), jay),
    ).toBe(true);
  });

  it("does not match a name inside another word", () => {
    const berg = { ...nothing, follows: ["Berg"] };
    expect(matchesCriteria(makeEvent({ title: "Bergakungen" }), berg)).toBe(
      false,
    );
    expect(matchesCriteria(makeEvent({ title: "Jocke Berg" }), berg)).toBe(
      true,
    );
  });

  it("matches a name with the genitive s (Tjajkovskijs pianokonsert)", () => {
    const tj = { ...nothing, follows: ["Tjajkovskij"] };
    expect(
      matchesCriteria(makeEvent({ title: "Tjajkovskijs pianokonsert" }), tj),
    ).toBe(true);
  });

  it("changes the fingerprint when the spellings change", () => {
    expect(criteriaFingerprint(berg)).not.toBe(
      criteriaFingerprint({ ...berg, aliases: {} }),
    );
  });
});

describe("matchReasons: names in the event", () => {
  const sibelius = { ...nothing, follows: ["Sibelius"] };

  it("matches a follow among the names read from the event's text", () => {
    const event = makeEvent({
      title: "Nyårskonsert",
      names: ["Jean Sibelius"],
    });
    expect(matchReasons(event, sibelius)).toEqual([
      { kind: "follows", label: "Sibelius" },
    ]);
  });

  it("matches a follow in the venue's text while fetching, before the names are read", () => {
    const event = makeEvent({
      title: "Nyårskonsert",
      sourceText: "Exempeltext: orkestern spelar Sibelius och Grieg.",
    });
    expect(matchesCriteria(event, sibelius)).toBe(true);
    expect(matchesCriteria({ ...event, sourceText: undefined }, sibelius)).toBe(
      false,
    );
  });
});
