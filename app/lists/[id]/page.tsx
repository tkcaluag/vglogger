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

type ListGameRating = {
  game_id: number;
  rating: number | string | null;
};

const LIST_SORTS = [
  { value: "position", label: "List order" },
  { value: "recent", label: "Recently added" },
  { value: "rating", label: "Highest rated" },
  { value: "rating-asc", label: "Lowest rated" },
  { value: "name", label: "A to Z" },
  { value: "name-desc", label: "Z to A" },
] as const;

function getItemGame(item: ListItem): Game | null {
  return Array.isArray(item.games) ? item.games[0] ?? null : item.games;
}

function getListHref(listId: string, search: string, sort: string) {
  const params = new URLSearchParams();
  if (search) params.set("q", search);
  if (sort !== "position") params.set("sort", sort);

  const query = params.toString();
  return `/lists/${listId}${query ? `?${query}` : ""}`;
}

function ListLoading() {
  return (
    <main className="catalog-shell profile-shell">
      <p className="game-loading" role="status">Loading list...</p>
    </main>
  );
}

async function ListContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string | string[]; sort?: string | string[] }>;
}) {
  await connection();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    notFound();
  }

  const search = typeof query.q === "string" ? query.q.trim() : "";
  const requestedSort = typeof query.sort === "string" ? query.sort : "";
  const selectedSort =
    LIST_SORTS.find((sort) => sort.value === requestedSort)?.value ?? "position";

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
  const gameIds = items
    .map(getItemGame)
    .filter((game): game is Game => game !== null)
    .map((game) => game.igdb_id);
  const ratingsResult = gameIds.length
    ? await supabase
        .from("logs")
        .select("game_id, rating")
        .eq("user_id", listData.user_id)
        .in("game_id", gameIds)
    : { data: [], error: null };
  if (ratingsResult.error) throw ratingsResult.error;

  const ratingRows = (ratingsResult.data ?? []) as ListGameRating[];
  const gameRatings = new Map(
    ratingRows.map((row) => [row.game_id, row.rating] as const),
  );
  const getItemRating = (item: ListItem) => {
    const game = getItemGame(item);
    return game ? gameRatings.get(game.igdb_id) ?? null : null;
  };
  const visibleItems = items
    .filter((item) => {
      const game = getItemGame(item);
      return !search || Boolean(game?.name.toLowerCase().includes(search.toLowerCase()));
    })
    .sort((a, b) => {
      const aGame = getItemGame(a);
      const bGame = getItemGame(b);
      if (!aGame) return bGame ? 1 : a.position - b.position;
      if (!bGame) return -1;

      if (selectedSort === "recent") return b.position - a.position;
      if (selectedSort === "rating" || selectedSort === "rating-asc") {
        const aRating = getItemRating(a);
        const bRating = getItemRating(b);
        if (aRating === null) return bRating === null ? a.position - b.position : 1;
        if (bRating === null) return -1;

        const ratingDifference = Number(aRating) - Number(bRating);
        return (
          (selectedSort === "rating" ? -ratingDifference : ratingDifference) ||
          a.position - b.position
        );
      }
      if (selectedSort === "name") {
        return (
          aGame.name.localeCompare(bGame.name, undefined, { sensitivity: "base" }) ||
          a.position - b.position
        );
      }
      if (selectedSort === "name-desc") {
        return (
          bGame.name.localeCompare(aGame.name, undefined, { sensitivity: "base" }) ||
          a.position - b.position
        );
      }
      return a.position - b.position;
    });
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
        <div className="collection-controls">
          <form method="get" className="collection-search-form" role="search">
            <input
              type="search"
              name="q"
              aria-label="Search games in this list"
              placeholder="Search games in this list..."
              defaultValue={search}
            />
            {selectedSort !== "position" ? (
              <input type="hidden" name="sort" value={selectedSort} />
            ) : null}
            <button type="submit">Search</button>
            {search ? (
              <Link className="collection-clear-link" href={getListHref(id, "", selectedSort)}>
                Clear
              </Link>
            ) : null}
          </form>
          <div className="profile-sort-controls collection-sort-controls">
            <span className="profile-sort-label">Sort by</span>
            <nav className="profile-sort-options" aria-label="Sort games in this list">
              {LIST_SORTS.map((sort) => (
                <Link
                  key={sort.value}
                  href={getListHref(id, search, sort.value)}
                  aria-current={selectedSort === sort.value ? "page" : undefined}
                >
                  {sort.label}
                </Link>
              ))}
            </nav>
          </div>
          <p className="collection-match-count">
            Showing {visibleItems.length} of {items.length}{" "}
            {items.length === 1 ? "game" : "games"}
          </p>
          {selectedSort === "rating" || selectedSort === "rating-asc" ? (
            <p className="collection-rating-note">
              Ratings are based on the list owner’s game log.
            </p>
          ) : null}
        </div>
      ) : null}

      {items.length ? (
        visibleItems.length ? (
          <div className="game-grid list-game-grid">
            {visibleItems.map((item) => {
              const game = getItemGame(item);
              if (!game) return null;
              const coverImage = getIgdbCoverImageUrl(game.cover_url);
              const rating = getItemRating(item);
              return (
                <article className="list-game-item" key={game.igdb_id}>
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
                    {rating !== null ? (
                      <p className="profile-game-rating">
                        {Number(rating).toFixed(1)} / 5
                      </p>
                    ) : null}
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
            No games match “{search}”.
          </p>
        )
      ) : (
        <p className="no-reviews list-empty">
          {isOwner ? "This list is empty. Add games from their game pages." : "This list has no games yet."}
        </p>
      )}
    </main>
  );
}

export default function ListPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string | string[]; sort?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<ListLoading />}>
      <ListContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
