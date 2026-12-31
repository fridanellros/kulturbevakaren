import {
  HOME_REGIONS,
  isHomeRegion,
  regionName,
  regionOfCity,
} from "./regions";

describe("regions", () => {
  it("has Stor-Stockholm first, as the default, and Göteborgsregionen", () => {
    expect(HOME_REGIONS.map(({ id }) => id)).toEqual(["stockholm", "goteborg"]);
  });

  it("names a region in a sentence", () => {
    expect(regionName("stockholm")).toBe("Stor-Stockholm");
    expect(regionName("goteborg")).toBe("Göteborgsregionen");
    expect(regionName("sverige")).toBe("Sverige");
    expect(regionName("norden")).toBe("Norden");
    expect(regionName("skåne")).toBe("Skåne");
  });

  it("knows the home regions a person can choose", () => {
    expect(isHomeRegion("goteborg")).toBe(true);
    expect(isHomeRegion("sverige")).toBe(false);
    expect(isHomeRegion("constructor")).toBe(false);
  });
});

describe("regionOfCity", () => {
  it("puts the municipalities of the home regions in them, whatever the case", () => {
    expect(regionOfCity("GÖTEBORG")).toBe("goteborg");
    expect(regionOfCity("Mölndal")).toBe("goteborg");
    expect(regionOfCity("Kungsbacka")).toBe("goteborg");
    expect(regionOfCity("Solna")).toBe("stockholm");
    expect(regionOfCity("Södertälje")).toBe("stockholm");
    expect(regionOfCity("Stockholm")).toBe("stockholm");
  });

  it("puts the other Nordic countries' cities in Norden, and the rest of Sweden in Sverige", () => {
    expect(regionOfCity("OSLO")).toBe("norden");
    expect(regionOfCity("København")).toBe("norden");
    expect(regionOfCity("Köpenhamn")).toBe("norden");
    expect(regionOfCity("Helsinki")).toBe("norden");
    expect(regionOfCity("Køpenhamn")).toBe("norden");
    expect(regionOfCity("Tromsø")).toBe("norden");
    expect(regionOfCity("Narvik")).toBe("norden");
    expect(regionOfCity("Rättvik")).toBe("sverige");
    expect(regionOfCity("Höga Kusten")).toBe("sverige");
  });
});
