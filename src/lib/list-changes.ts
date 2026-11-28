// Which lists to add an item to and take it off (KAM-108). Pure, so it's
// unit-tested. `desired` is null when the form had no list picker, which
// changes nothing.
export function listChanges(
  current: string[],
  desired: string[] | null,
): { add: string[]; remove: string[] } {
  if (desired === null) return { add: [], remove: [] };
  const want = new Set(desired);
  const have = new Set(current);
  return {
    add: [...want].filter((id) => !have.has(id)),
    remove: [...have].filter((id) => !want.has(id)),
  };
}

// The picker's values from a submitted form.
export function desiredLists(form: {
  has(name: string): boolean;
  getAll(name: string): FormDataEntryValue[];
}): string[] | null {
  if (!form.has("wishlist_ids_present")) return null;
  return [
    ...new Set(
      form
        .getAll("wishlist_ids")
        .filter((v): v is string => typeof v === "string"),
    ),
  ];
}
