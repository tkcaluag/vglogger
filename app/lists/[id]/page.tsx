import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getIgdbCoverImageUrl } from "@/lib/igdb-image";
import { createClient } from "@/lib/supabase/server";
import ListEditor from "../list-editor";
import RemoveListItemButton from "../remove-list-item-button";

type Game = {
  igdb_id: number;
  name: string;
  cover_url: string | null;
};

type ListItem = {
  position: number;
  games: Game | Game[] | null;
};

function getItemGame(item: ListItem): Game | null {
  return Array.isArray(item.games) ? item.games[0] ?? null : item.games;
}

function ListLoading() {
  return (
    <main className="catalog-shell profile-shell">
      <p className="game-loading" role="status">Loading list...</p>
    </main>
  );
}

async function ListContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    notFound();
  }

  const supabase = await createClient();
  const [
    { data: listData, error: listError },
    {
      data: { user },
      error: authError,
    },
  ] = await Promise.all([
    supabase
      .from("lists")
      .select("id, user_id, title, description, is_public")
      .eq("id", id)
      .maybeSingle(),
    supabase.auth.getUser(),
  ]);
  if (listError) throw listError;
  if (authError && authError.name !== "AuthSessionMissingError") throw authError;
  if (!listData) notFound();

  const [ownerResult, itemsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("username")
      .eq("id", listData.user_id)
      .maybeSingle(),
    supabase
      .from("list_items")
      .select("position, games(igdb_id, name, cover_url)")
      .eq("list_id", id)
      .order("position", { ascending: true }),
  ]);
  if (ownerResult.error) throw ownerResult.error;
  if (itemsResult.error) throw itemsResult.error;

  const items = (itemsResult.data ?? []) as ListItem[];
  const isOwner = user?.id === listData.user_id;
  const username =
    typeof ownerResult.data?.username === "string" ? ownerResult.data.username : null;

  return (
    <main className="catalog-shell profile-shell list-detail-shell">
      <Link className="catalog-label back-link" href="/lists">BACK TO LISTS</Link>
      <header className="list-detail-header">
        <div>
          <p className="eyebrow">
            {listData.is_public ? "Public list" : "Private list"}
          </p>
          <h1>{listData.title}</h1>
          {listData.description ? <p className="list-description">{listData.description}</p> : null}
          <p className="list-owner">
            Curated by{" "}
            {username ? (
              <Link href={`/u/${encodeURIComponent(username)}`}>{username}</Link>
            ) : (
              "a VGLogger player"
            )}
          </p>
        </div>
        <span className="result-count">
          {items.length} {items.length === 1 ? "GAME" : "GAMES"}
        </span>
      </header>

      {isOwner ? (
        <ListEditor
          id={listData.id}
          title={listData.title}
          description={listData.description}
          isPublic={listData.is_public}
        />
      ) : null}

      {items.length ? (
        <div className="game-grid list-game-grid">
          {items.map((item, index) => {
            const game = getItemGame(item);
            if (!game) return null;
            const coverImage = getIgdbCoverImageUrl(game.cover_url);
            return (
              <article className="list-game-item" key={`${game.igdb_id}-${index}`}>
                <Link className="game-card" href={`/games/${game.igdb_id}`}>
                  <div className="cover-frame">
                    {coverImage ? (
                      <Image
                        src={coverImage}
                        alt={`${game.name} cover art`}
                        fill
                        unoptimized
                        sizes="(max-width: 600px) 45vw, (max-width: 900px) 30vw, 23vw"
                      />
                    ) : (
                      <div className="cover-fallback" aria-label="No cover art available">
                        <span>{game.name.slice(0, 1).toUpperCase()}</span>
                      </div>
                    )}
                  </div>
                  <h3>{game.name}</h3>
                </Link>
                {isOwner ? (
                  <RemoveListItemButton listId={id} gameId={game.igdb_id} />
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <p className="no-reviews list-empty">
          {isOwner ? "This list is empty. Add games from their game pages." : "This list has no games yet."}
        </p>
      )}
    </main>
  );
}

export default function ListPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<ListLoading />}>
      <ListContent params={params} />
    </Suspense>
  );
}
