import { describe, expect, it } from "vitest";
import { nextSaved, savedCounts } from "./saved";

describe("saved lists", () => {
  it("tapping the same mark again takes the artist off the list", () => {
    const once = nextSaved({}, "a3", "look");
    expect(once).toEqual({ a3: "look" });
    expect(nextSaved(once, "a3", "look")).toEqual({});
  });

  it("the to-book mark moves an artist out of to-look", () => {
    const moved = nextSaved({ a3: "look" }, "a3", "book");
    expect(moved).toEqual({ a3: "book" });
    expect(savedCounts(moved)).toEqual({ total: 1, look: 0, book: 1 });
  });

  it("counts both lists separately", () => {
    expect(savedCounts({ a1: "look", a2: "book", a3: "book" })).toEqual({ total: 3, look: 1, book: 2 });
  });

  it("handles empty maps and non-existent artist un-saving cleanly without mutation", () => {
    const original = { "b4e07358-1234-4567-89ab-cdef01234567": "look" as const };
    const result = nextSaved(original, "non-existent-id", "look");
    expect(result["non-existent-id"]).toBe("look");
    expect(result["b4e07358-1234-4567-89ab-cdef01234567"]).toBe("look");
    // Verify pure immutability
    expect(original).not.toHaveProperty("non-existent-id");
  });

  it("handles rapid alternating toggle sequences producing correct terminal state", () => {
    let state = {};
    const id = "c5f18469-89ab-4567-89ab-cdef01234567";
    // 5 rapid taps
    state = nextSaved(state, id, "look"); // on
    state = nextSaved(state, id, "look"); // off
    state = nextSaved(state, id, "look"); // on
    state = nextSaved(state, id, "look"); // off
    state = nextSaved(state, id, "look"); // on
    expect(state).toEqual({ [id]: "look" });
    expect(savedCounts(state)).toEqual({ total: 1, look: 1, book: 0 });
  });
});
