// Wide view (KAM-110) is remembered in this cookie, so the server renders
// the right page width first. Kept out of the "use client" module: a value
// imported from one into a server component is a client reference, not the
// string.
export const WIDE_VIEW_COOKIE = "cubby_wide";
