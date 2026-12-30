import { decodeHtml, htmlToText } from "./html";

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

describe("htmlToText", () => {
  it("turns HTML into plain text: no tags, entities decoded, spaces collapsed", () => {
    expect(
      htmlToText(
        "<p>Gitarrfusion i <strong>&ouml;verljuds</strong>hastighet.</p>\n\n<p>Med&nbsp;Dennis&#8217;s band.</p><script>x()</script>",
      ),
    ).toBe("Gitarrfusion i överljudshastighet. Med Dennis’s band.");
  });

  it("cuts a long text at a word, so a request stays small", () => {
    const text = htmlToText(`<p>${"ord ".repeat(1000)}</p>`, 20);

    expect(text).toBe("ord ord ord ord ord…");
  });
});
