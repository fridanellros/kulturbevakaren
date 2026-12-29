import { decodeHtml } from "./html";

describe("decodeHtml", () => {
  it("decodes the numeric entities WordPress puts in titles", () => {
    expect(decodeHtml("Kombobiljett: Tamikrest &#038; Devon Rexi")).toBe(
      "Kombobiljett: Tamikrest & Devon Rexi",
    );
    expect(decodeHtml("Miriam Aïda &#8211; Loving the Hero")).toBe(
      "Miriam Aïda – Loving the Hero",
    );
    expect(decodeHtml("Caf&#xE9;")).toBe("Café");
  });

  it("decodes the common named entities", () => {
    expect(decodeHtml("&quot;A&quot; &amp; &lt;B&gt; &hellip;&nbsp;")).toBe(
      '"A" & <B> …\u00a0',
    );
  });

  it("leaves unknown entities and plain text alone", () => {
    expect(decodeHtml("&bogus; 100% & mer")).toBe("&bogus; 100% & mer");
  });
});
