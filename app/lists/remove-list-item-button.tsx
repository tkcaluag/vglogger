"use client";

import { useActionState } from "react";
import { removeGameFromList } from "./actions";

export default function RemoveListItemButton({
  listId,
  gameId,
}: {
  listId: string;
  gameId: number;
}) {
  const action = removeGameFromList.bind(null, listId);
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="remove-list-item-form">
      <input type="hidden" name="game_id" value={gameId} />
      {state.error ? (
        <p className="auth-message auth-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} aria-label={`Remove game ${gameId}`}>
        {pending ? "Removing..." : "Remove"}
      </button>
    </form>
  );
}
