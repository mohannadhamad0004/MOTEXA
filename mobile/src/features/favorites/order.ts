export type FavoriteKind = "shop" | "company" | "driver" | "truck";
export type Favorite = {
  kind: FavoriteKind;
  id: string;
  name: string;
  nameAr?: string | null;
  companyId?: string;
  companyName?: string;
};

export const favoriteKey = (kind: FavoriteKind, id: string) => kind + ":" + id;

// Preserve server order within each group. Never put filtered-out rows back.
export function favoritesFirst<T extends { id: string }>(
  rows: T[], kind: FavoriteKind, saved: ReadonlySet<string>, explicitSort = false,
) {
  if (explicitSort || !saved.size) return rows;
  const first: T[] = [], rest: T[] = [];
  for (const item of rows) (saved.has(favoriteKey(kind, item.id)) ? first : rest).push(item);
  return first.length ? first.concat(rest) : rows;
}
