// The Add item duplicate message (KAM-107). Pure, so it's unit-tested.
export function savedItemMessage(match: {
  title: string;
  where: "wishlist" | "purchased" | "gifted" | "closet" | "archived";
  purchasedAt: string | null;
}): { heading: string; detail: string; href: (id: string) => string } {
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  switch (match.where) {
    case "purchased":
      return {
        heading: "You've bought this before",
        detail: match.purchasedAt
          ? `${match.title}, bought ${day(match.purchasedAt)}.`
          : `${match.title} is in your Purchased tab.`,
        href: (id) => `/items/${id}/edit`,
      };
    case "gifted":
      return {
        heading: "You were given this",
        detail: `${match.title} is in your Gifted tab.`,
        href: (id) => `/items/${id}/edit`,
      };
    case "closet":
      return {
        heading: "Already in your closet",
        detail: `${match.title}.`,
        href: (id) => `/items/${id}/edit?from=closet`,
      };
    case "archived":
      return {
        heading: "You archived this",
        detail: `${match.title} is in your archive. You can restore it instead.`,
        href: () => "/check-in",
      };
    default:
      return {
        heading: "Looks like it's already on your wishlist",
        detail: `${match.title}.`,
        href: (id) => `/items/${id}/edit`,
      };
  }
}
