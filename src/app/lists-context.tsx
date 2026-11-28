"use client";

import { createContext, useContext, type ReactNode } from "react";

// All of the owner's lists, for the "Add to list" picker in an item's
// details (KAM-108), without threading them through every card.
type ListOption = { id: string; name: string };
const ListsContext = createContext<ListOption[]>([]);

export function ListsProvider({
  lists,
  children,
}: {
  lists: ListOption[];
  children: ReactNode;
}) {
  return (
    <ListsContext.Provider value={lists}>{children}</ListsContext.Provider>
  );
}

export const useAllLists = () => useContext(ListsContext);
