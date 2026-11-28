import { describe, expect, it } from "vitest";
import { desiredLists, listChanges } from "./list-changes";

describe("listChanges", () => {
  it("adds newly ticked lists and removes unticked ones", () => {
    expect(listChanges(["a", "b"], ["b", "c"])).toEqual({
      add: ["c"],
      remove: ["a"],
    });
    expect(listChanges(["a"], [])).toEqual({ add: [], remove: ["a"] });
  });

  it("changes nothing without a picker", () => {
    expect(listChanges(["a"], null)).toEqual({ add: [], remove: [] });
  });
});

describe("desiredLists", () => {
  it("reads the picker, or null when it wasn't on the form", () => {
    const form = new FormData();
    expect(desiredLists(form)).toBeNull();
    form.set("wishlist_ids_present", "1");
    expect(desiredLists(form)).toEqual([]);
    form.append("wishlist_ids", "a");
    form.append("wishlist_ids", "a");
    form.append("wishlist_ids", "b");
    expect(desiredLists(form)).toEqual(["a", "b"]);
  });
});
