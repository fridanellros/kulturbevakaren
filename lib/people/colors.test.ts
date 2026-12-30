import { personTone } from "./colors";

describe("personTone", () => {
  it("gives each person one of four colours, the same every time", () => {
    expect([1, 2, 3, 4, 5].map(personTone)).toEqual([
      "tone-0",
      "tone-1",
      "tone-2",
      "tone-3",
      "tone-0",
    ]);
  });
});
