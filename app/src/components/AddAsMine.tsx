/**
 * AddAsMine.tsx - the way out when a search finds nothing: "Add 'nut croissant' as my food".
 * The button opens the new-food form with the name already typed in. Saved foods are always under "Mine",
 * so the next time the food is one tap away.
 */
import { PlusIcon } from "./Icons";

export function AddAsMine({ name, onAdd }: { name: string; onAdd: () => void }) {
  return (
    <div className="card flat stack-sm add-as-mine">
      <p className="small">Not in the list yet? Type it in once from the pack. Then it is yours, always under Mine.</p>
      <button type="button" className="btn btn-primary btn-block" onClick={onAdd}>
        <PlusIcon size={18} /> Add "{name}" as my food
      </button>
    </div>
  );
}
