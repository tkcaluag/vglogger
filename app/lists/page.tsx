import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import CreateListForm from "./create-list-form";

type UserList = {
  id: string;
  title: string;
  description: string | null;
  is_public: boolean;
};

function ListsLoading() {
  return (
    <main className="catalog-shell profile-shell">
      <p className="game-loading" role="status">Loading lists...</p>
    </main>
  );
}

async function ListsContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError && authError.name !== "AuthSessionMissingError") throw authError;

  const listsResult = user
    ? await supabase
        .from("lists")
        .select("id, title, description, is_public")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
    : { data: [], error: null };
  if (listsResult.error) throw listsResult.error;
  const lists = (listsResult.data ?? []) as UserList[];

  return (
    <main className="catalog-shell profile-shell lists-shell">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Collections</p>
          <h1 className="lists-title">Your lists</h1>
        </div>
      </div>
      {user ? (
        <div className="lists-layout">
          <section className="list-create-card" aria-labelledby="create-list-heading">
            <h2 id="create-list-heading">Create a list</h2>
            <CreateListForm />
          </section>
          <section className="user-lists" aria-labelledby="your-lists-heading">
            <div className="section-heading">
              <h2 id="your-lists-heading">Your collections</h2>
              <span className="result-count">{lists.length} LISTS</span>
            </div>
            {lists.length ? (
              <ul className="list-link-grid">
                {lists.map((list) => (
                  <li key={list.id}>
                    <Link href={`/lists/${list.id}`} className="list-link-card">
                      <span className="list-visibility">
                        {list.is_public ? "Public" : "Private"}
                      </span>
                      <h3>{list.title}</h3>
                      <p>{list.description || "No description."}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="no-reviews">You have not created any lists yet.</p>
            )}
          </section>
        </div>
      ) : (
        <p className="login-prompt">
          <Link href="/login">Log in</Link> to create and manage your lists.
        </p>
      )}
    </main>
  );
}

export default function ListsPage() {
  return (
    <Suspense fallback={<ListsLoading />}>
      <ListsContent />
    </Suspense>
  );
}
