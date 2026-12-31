import { HOME_REGIONS, isHomeRegion, regionName } from "./regions";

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
