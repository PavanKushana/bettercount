/**
 * FavouriteButton.tsx - the star on a food or dish. Starred ones come first when you add food.
 */
import { useLiveQuery } from "dexie-react-hooks";
import { db, setFavourite } from "../db";
import { StarIcon } from "./Icons";

export function FavouriteButton({ refId, name }: { refId: string; name: string }) {
  const on = useLiveQuery(async () => (await db.favourites.get(refId)) !== undefined, [refId], false);
  return (
    <button
      type="button"
      className={on ? "icon-btn star on" : "icon-btn star"}
      aria-pressed={on}
      aria-label={`Favourite: ${name}`}
      onClick={() => void setFavourite(refId, !on)}
    >
      <StarIcon />
    </button>
  );
}
