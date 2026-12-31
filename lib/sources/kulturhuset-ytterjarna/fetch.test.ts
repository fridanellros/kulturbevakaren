// @vitest-environment node
import { readFileSync } from "node:fs";
import type { SearchCriteria } from "@/lib/events/criteria";
import { fetchKulturhusetYtterjarnaEvents } from "./fetch";

const PAGE = "https://kulturhuset.nu/evenemang/";
const sample = readFileSync(
  new URL("./__fixtures__/evenemang.html", import.meta.url),
  "utf8",
);

function fakeFetch(asked: string[] = []) {
  return async (url: string): Promise<Response> => {
    asked.push(url);
    if (url !== PAGE) throw new Error(`Unexpected URL: ${url}`);
    return new Response(sample);
  };
}

const wanting = (
  types: SearchCriteria["interests"][number]["types"],
  from = "2026-12-30",
): SearchCriteria => ({
  follows: [],
  interests: [{ label: "scen", types, words: [] }],
  from,
});

const fetchAll = (criteria = wanting(["concert"]), asked: string[] = []) =>
  fetchKulturhusetYtterjarnaEvents(criteria, fakeFetch(asked));

describe("fetchKulturhusetYtterjarnaEvents", () => {
  it("reads the list of events once", async () => {
    const asked: string[] = [];

    await fetchAll(wanting(["concert"]), asked);

    expect(asked).toEqual([PAGE]);
  });

  it("makes an entry of each event, with its time, its types from its categories, as facts only", async () => {
    const events = await fetchAll();

    expect(
      events.find((event) => event.title.startsWith("Vårkonsert")),
    ).toEqual({
      source: "kulturhuset-ytterjarna",
      externalId:
        "varkonsert-med-eric-ericsons-kammarkor-chefdirigent-justin-doyle",
      title:
        "Vårkonsert med Eric Ericsons Kammarkör – Chefdirigent Justin Doyle",
      description: "Musik, Sång",
      venueName: "Kulturhuset i Ytterjärna",
      city: "Järna",
      startDate: "2027-05-29",
      endDate: "2027-05-29",
      url: "https://kulturhuset.nu/evenemangs/varkonsert-med-eric-ericsons-kammarkor-chefdirigent-justin-doyle/",
      types: ["concert"],
      performances: ["2027-05-29T19:00:00+02:00"],
    });
    expect(
      events.find((event) => event.title.startsWith("Händel på Händer")),
    ).toMatchObject({ types: ["circus", "concert"] });
    expect(
      events.find((event) => event.title.startsWith("Skoleurytmifestivalen")),
    ).toMatchObject({ types: ["dance"], description: "Dans, Eurytmi" });
  });

  it("makes one entry of a series with the same title, with each time", async () => {
    const events = await fetchAll();

    const lunch = events.filter((event) => event.title.startsWith("12:12"));
    expect(lunch).toHaveLength(1);
    expect(lunch[0]).toMatchObject({
      externalId: "1212-hemliga-artister-kulturtillskott-gratis",
      startDate: "2027-01-07",
      endDate: "2027-05-06",
      types: ["concert"],
    });
    expect(lunch[0]?.performances).toHaveLength(5);
  });

  it("leaves out performances before the from date", async () => {
    const events = await fetchAll(wanting(["concert"], "2027-04-01"));

    expect(
      events.find((event) => event.title.startsWith("12:12"))?.performances,
    ).toEqual(["2027-04-01T12:12:00+02:00", "2027-05-06T12:12:00+02:00"]);
    expect(
      events.find((event) => event.title.startsWith("Edsbergs")),
    ).toBeUndefined();
  });

  it("takes the title from the heading's link, allows any spacing in the date, and knows only its own categories", async () => {
    const page = `<article class="nyhet type-event event-category-musik event-category-constructor">
      <a href="https://kulturhuset.nu/evenemangs/bild/"><img src="x.jpg" alt=""></a>
      <h1><a href="https://kulturhuset.nu/evenemangs/exempelkonsert/" title="Exempelkonsert">Exempelkonsert</a></h1>
      <time class="date">fredag&nbsp;8/1\n2027  kl&nbsp;19:30</time>
    </article>
    <article class="nyhet type-event event-category-musik">
      <h1><a href="https://kulturhuset.nu/evenemangs/tom/"> </a></h1>
      <time class="date">lördag 9/1 2027 kl 19:30</time>
    </article>`;

    const events = await fetchKulturhusetYtterjarnaEvents(
      wanting(["concert"]),
      async () => new Response(page),
    );

    expect(events).toEqual([
      expect.objectContaining({
        title: "Exempelkonsert",
        url: "https://kulturhuset.nu/evenemangs/exempelkonsert/",
        description: "Musik",
        performances: ["2027-01-08T19:30:00+01:00"],
      }),
    ]);
  });

  it("asks nothing when nobody wants concerts, circus or dance, or follows anyone", async () => {
    const asked: string[] = [];

    expect(await fetchAll(wanting(["exhibition"]), asked)).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("fails clearly when the page no longer lists events", async () => {
    await expect(
      fetchKulturhusetYtterjarnaEvents(
        wanting(["concert"]),
        async () => new Response("<html><body>Ny webbplats</body></html>"),
      ),
    ).rejects.toThrow(/^Kulturhuset i Ytterjärna: no events listed/);
  });
});
