"use client";

import { useActionState } from "react";
import { createList } from "./actions";

export default function CreateListForm() {
  const [state, formAction, pending] = useActionState(createList, {});

  return (
    <form action={formAction} className="list-form">
      {state.error || state.success ? (
        <p
          className={state.error ? "auth-message auth-error" : "auth-message"}
          role={state.error ? "alert" : "status"}
        >
          {state.error || state.success}
        </p>
      ) : null}
      <label htmlFor="create-list-title">Title</label>
      <input
        id="create-list-title"
        name="title"
        maxLength={100}
        required
      />
      <label htmlFor="create-list-description">Description</label>
      <textarea
        id="create-list-description"
        name="description"
        maxLength={1000}
        rows={3}
      />
      <label htmlFor="create-list-visibility">Visibility</label>
      <select id="create-list-visibility" name="is_public" defaultValue="true">
        <option value="true">Public</option>
        <option value="false">Private</option>
      </select>
      <button type="submit" disabled={pending}>
        {pending ? "Creating..." : "Create list"}
      </button>
    </form>
  );
}
