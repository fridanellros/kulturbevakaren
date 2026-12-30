import { EVENT_TYPES } from "@/lib/events/types";
import { interestsFromFreeText } from "./free-text";

describe("interestsFromFreeText", () => {
  it("makes an interest of each phrase between commas or lines, of any type", () => {
    expect(interestsFromFreeText(" jazz, Svansjön\nstora band ")).toEqual([
      { label: "jazz", types: [...EVENT_TYPES], words: ["jazz"] },
      { label: "Svansjön", types: [...EVENT_TYPES], words: ["Svansjön"] },
      { label: "stora band", types: [...EVENT_TYPES], words: ["stora band"] },
    ]);
  });

  it("skips empty phrases and repeats", () => {
    expect(
      interestsFromFreeText("jazz,, Jazz ,\n").map((i) => i.label),
    ).toEqual(["jazz"]);
  });

  it("gives nothing for empty text", () => {
    expect(interestsFromFreeText("  \n ")).toEqual([]);
  });
});
