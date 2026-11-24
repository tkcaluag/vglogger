"use client";

import { useActionState } from "react";
import { deleteList, updateList } from "./actions";

type ListEditorProps = {
  id: string;
  title: string;
  description: string | null;
  isPublic: boolean;
};

export default function ListEditor({
  id,
  title,
  description,
  isPublic,
}: ListEditorProps) {
  const updateAction = updateList.bind(null, id);
  const [updateState, updateFormAction, updatePending] = useActionState(
    updateAction,
    {},
  );
  const deleteAction = deleteList.bind(null, id);
  const [deleteState, deleteFormAction, deletePending] = useActionState(
    deleteAction,
    {},
  );

  return (
    <aside className="list-owner-controls" aria-label="List owner controls">
      <form action={updateFormAction} className="list-form">
        {updateState.error || updateState.success ? (
          <p
            className={updateState.error ? "auth-message auth-error" : "auth-message"}
            role={updateState.error ? "alert" : "status"}
          >
            {updateState.error || updateState.success}
          </p>
        ) : null}
        <label htmlFor="edit-list-title">Edit title</label>
        <input
          id="edit-list-title"
          name="title"
          defaultValue={title}
          maxLength={100}
          required
        />
        <label htmlFor="edit-list-description">Edit description</label>
        <textarea
          id="edit-list-description"
          name="description"
          defaultValue={description ?? ""}
          maxLength={1000}
          rows={3}
        />
        <label htmlFor="edit-list-visibility">Visibility</label>
        <select
          id="edit-list-visibility"
          name="is_public"
          defaultValue={isPublic ? "true" : "false"}
        >
          <option value="true">Public</option>
          <option value="false">Private</option>
        </select>
        <button type="submit" disabled={updatePending}>
          {updatePending ? "Saving..." : "Save changes"}
        </button>
      </form>
      <form action={deleteFormAction} className="delete-log-form list-delete-form">
        {deleteState.error || deleteState.success ? (
          <p
            className={deleteState.error ? "auth-message auth-error" : "auth-message"}
            role={deleteState.error ? "alert" : "status"}
          >
            {deleteState.error || deleteState.success}
          </p>
        ) : null}
        <button type="submit" disabled={deletePending}>
          {deletePending ? "Deleting..." : "Delete list"}
        </button>
      </form>
    </aside>
  );
}
