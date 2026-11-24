"use server";

import { revalidatePath } from "next/cache";
import { ensureGameCached } from "@/lib/ensure-game-cached";
import { createClient } from "@/lib/supabase/server";

export type ListActionState = { error?: string; success?: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TITLE_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 1000;

function getStringField(formData: FormData, name: string): string | null {
  const value = formData.get(name);
  return typeof value === "string" ? value : null;
}

async function getAuthenticatedClient() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error && error.name !== "AuthSessionMissingError") {
      return { error: "Could not verify your account. Please try again." };
    }
    if (!user) return { error: "Log in to manage lists." };
    return { supabase, user };
  } catch {
    return { error: "Could not verify your account. Please try again." };
  }
}

function parseListFields(formData: FormData) {
  const titleValue = getStringField(formData, "title");
  const descriptionValue = getStringField(formData, "description");
  const isPublicValue = getStringField(formData, "is_public");
  if (titleValue === null || descriptionValue === null || isPublicValue === null) {
    return { error: "Submit valid values for every field." };
  }

  const title = titleValue.trim();
  const description = descriptionValue.trim();
  if (!title || title.length > MAX_TITLE_LENGTH) {
    return { error: `Titles must be 1-${MAX_TITLE_LENGTH} characters.` };
  }
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return {
      error: `Descriptions must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`,
    };
  }
  if (isPublicValue !== "true" && isPublicValue !== "false") {
    return { error: "Choose whether this list is public or private." };
  }

  return { title, description, isPublic: isPublicValue === "true" };
}

function isValidGameId(value: string): boolean {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

async function ownsList(
  supabase: Awaited<ReturnType<typeof createClient>>,
  listId: string,
  userId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("lists")
    .select("id")
    .eq("id", listId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return Boolean(data);
}

function revalidateLists(listId?: string) {
  revalidatePath("/lists");
  if (listId) revalidatePath(`/lists/${listId}`);
  revalidatePath("/u/[username]", "page");
}

export async function createList(
  _previousState: ListActionState,
  formData: FormData,
): Promise<ListActionState> {
  void _previousState;
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };

  const fields = parseListFields(formData);
  if ("error" in fields) return { error: fields.error };

  try {
    const { error } = await auth.supabase.from("lists").insert({
      user_id: auth.user.id,
      title: fields.title,
      description: fields.description || null,
      is_public: fields.isPublic,
    });
    if (error) return { error: "Could not create the list. Please try again." };
    revalidateLists();
    return { success: "Your list has been created." };
  } catch {
    return { error: "Could not create the list. Please try again." };
  }
}

export async function updateList(
  listId: string,
  _previousState: ListActionState,
  formData: FormData,
): Promise<ListActionState> {
  void _previousState;
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };
  if (typeof listId !== "string" || !UUID_PATTERN.test(listId)) {
    return { error: "This list has an invalid ID." };
  }

  const fields = parseListFields(formData);
  if ("error" in fields) return { error: fields.error };

  try {
    if (!(await ownsList(auth.supabase, listId, auth.user.id))) {
      return { error: "You do not have permission to edit this list." };
    }
    const { error } = await auth.supabase
      .from("lists")
      .update({
        title: fields.title,
        description: fields.description || null,
        is_public: fields.isPublic,
      })
      .eq("id", listId)
      .eq("user_id", auth.user.id);

    if (error) return { error: "Could not update the list. Please try again." };
    revalidateLists(listId);
    return { success: "Your list has been updated." };
  } catch {
    return { error: "Could not update the list. Please try again." };
  }
}

export async function deleteList(
  listId: string,
  _previousState: ListActionState,
  _formData: FormData,
): Promise<ListActionState> {
  void _previousState;
  void _formData;
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };
  if (typeof listId !== "string" || !UUID_PATTERN.test(listId)) {
    return { error: "This list has an invalid ID." };
  }

  try {
    if (!(await ownsList(auth.supabase, listId, auth.user.id))) {
      return { error: "You do not have permission to delete this list." };
    }
    const { error: itemsError } = await auth.supabase
      .from("list_items")
      .delete()
      .eq("list_id", listId);
    if (itemsError) {
      return { error: "Could not delete the list. Please try again." };
    }

    const { error } = await auth.supabase
      .from("lists")
      .delete()
      .eq("id", listId)
      .eq("user_id", auth.user.id);

    if (error) return { error: "Could not delete the list. Please try again." };
    revalidateLists(listId);
    return { success: "Your list has been deleted." };
  } catch {
    return { error: "Could not delete the list. Please try again." };
  }
}

export async function addGameToList(
  gameId: string,
  _previousState: ListActionState,
  formData: FormData,
): Promise<ListActionState> {
  void _previousState;
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };
  if (typeof gameId !== "string" || !isValidGameId(gameId)) {
    return { error: "This game has an invalid ID." };
  }

  const listId = getStringField(formData, "list_id");
  if (!listId || !UUID_PATTERN.test(listId)) {
    return { error: "Choose a valid list." };
  }

  try {
    if (!(await ownsList(auth.supabase, listId, auth.user.id))) {
      return { error: "Choose one of your lists." };
    }
    await ensureGameCached(Number(gameId));

    const { data: lastItem, error: positionError } = await auth.supabase
      .from("list_items")
      .select("position")
      .eq("list_id", listId)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (positionError) {
      return { error: "Could not add the game to this list. Please try again." };
    }

    const { error } = await auth.supabase.from("list_items").insert({
      list_id: listId,
      game_id: Number(gameId),
      position: (lastItem?.position ?? -1) + 1,
    });
    if (error) {
      return {
        error:
          error.code === "23505"
            ? "This game is already in that list."
            : "Could not add the game to this list. Please try again.",
      };
    }

    revalidateLists(listId);
    revalidatePath(`/games/${gameId}`);
    return { success: "The game has been added to your list." };
  } catch (error) {
    if (error instanceof Error && error.message === "This game could not be found in IGDB.") {
      return { error: error.message };
    }
    return { error: "Could not add the game to this list. Please try again." };
  }
}

export async function removeGameFromList(
  listId: string,
  _previousState: ListActionState,
  formData: FormData,
): Promise<ListActionState> {
  void _previousState;
  const auth = await getAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };
  if (typeof listId !== "string" || !UUID_PATTERN.test(listId)) {
    return { error: "This list has an invalid ID." };
  }

  const gameId = getStringField(formData, "game_id");
  if (!gameId || !isValidGameId(gameId)) {
    return { error: "This game has an invalid ID." };
  }

  try {
    if (!(await ownsList(auth.supabase, listId, auth.user.id))) {
      return { error: "You do not have permission to edit this list." };
    }
    const { error } = await auth.supabase
      .from("list_items")
      .delete()
      .eq("list_id", listId)
      .eq("game_id", Number(gameId));

    if (error) return { error: "Could not remove the game. Please try again." };
    revalidateLists(listId);
    revalidatePath(`/games/${gameId}`);
    return { success: "The game has been removed from your list." };
  } catch {
    return { error: "Could not remove the game. Please try again." };
  }
}
