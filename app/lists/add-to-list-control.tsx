"use client";

import { useActionState } from "react";
import { addGameToList } from "./actions";

type UserList = { id: string; title: string };

export default function AddToListControl({
  gameId,
  lists,
}: {
  gameId: string;
  lists: UserList[];
}) {
  const action = addGameToList.bind(null, gameId);
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="add-to-list-form">
      {state.error || state.success ? (
        <p
          className={state.error ? "auth-message auth-error" : "auth-message"}
          role={state.error ? "alert" : "status"}
        >
          {state.error || state.success}
        </p>
      ) : null}
      <label htmlFor="add-game-list">Add to list</label>
      <div className="add-to-list-fields">
        <select id="add-game-list" name="list_id" defaultValue="" required>
          <option value="" disabled>
            Choose a list
          </option>
          {lists.map((list) => (
            <option key={list.id} value={list.id}>
              {list.title}
            </option>
          ))}
        </select>
        <button type="submit" disabled={pending}>
          {pending ? "Adding..." : "Add"}
        </button>
      </div>
    </form>
  );
}
