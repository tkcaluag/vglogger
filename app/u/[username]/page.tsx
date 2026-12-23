import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getIgdbCoverImageUrl } from "@/lib/igdb-image";
import { createClient } from "@/lib/supabase/server";

type Profile = {
  id: string;
  username: string;
  created_at: string;
};

type LoggedGame = {
  igdb_id: number;
  name: string;
  cover_url: string | null;
};

type ProfileLog = {
  created_at: string;
  status: string;
  rating: number | string | null;
  games: LoggedGame | LoggedGame[] | null;
};

type ProfileList = {
  id: string;
  title: string;
  description: string | null;
  is_public: boolean;
};

const PROFILE_STATUSES = [
  { value: "all", label: "All" },
  { value: "played", label: "Played" },
  { value: "playing", label: "Playing" },
  { value: "backlog", label: "Backlog" },
  { value: "wishlist", label: "Wishlist" },
  { value: "dropped", label: "Dropped" },
] as const;

const PROFILE_SORTS = [
  { value: "recent", label: "Most recent" },
  { value: "rating", label: "Highest rated" },
  { value: "rating-asc", label: "Lowest rated" },
  { value: "name", label: "A to Z" },
] as const;

function getLoggedGame(log: ProfileLog) {
  return Array.isArray(log.games) ? log.games[0] : log.games;
}

function getProfileHref(
  username: string,
  status: string,
  sort: string,
  search: string,
) {
  const params = new URLSearchParams();
  if (status !== "all") params.set("status", status);
  if (sort !== "recent") params.set("sort", sort);
  if (search) params.set("q", search);

  const query = params.toString();
  return `/u/${encodeURIComponent(username)}${query ? `?${query}` : ""}`;
}

function ProfileLoading() {
  return (
    <main className="catalog-shell">
      <p className="game-loading" role="status">Loading profile...</p>
    </main>
  );
}

async function ProfileDetails({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{
    status?: string | string[];
    sort?: string | string[];
    q?: string | string[];
  }>;
}) {
  await connection();

  const [{ username }, query] = await Promise.all([params, searchParams]);
  const requestedStatus = Array.isArray(query.status) ? "" : query.status;
  const requestedSort = Array.isArray(query.sort) ? "" : query.sort;
  const search = typeof query.q === "string" ? query.q.trim() : "";
  const selectedStatus =
    PROFILE_STATUSES.find((status) => status.value === requestedStatus)?.value ??
    "all";
  const selectedSort =
    PROFILE_SORTS.find((sort) => sort.value === requestedSort)?.value ?? "recent";
  const supabase = await createClient();
  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("id, username, created_at")
    .eq("username", username)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profileData) notFound();

  const profile = profileData as Profile;
  const [logsResult, listsResult] = await Promise.all([
    supabase
      .from("logs")
      .select("created_at, status, rating, games(igdb_id, name, cover_url)")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("lists")
      .select("id, title, description, is_public")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false }),
  ]);

  if (logsResult.error) throw logsResult.error;
  if (listsResult.error) throw listsResult.error;

  const logs = (logsResult.data ?? []) as ProfileLog[];
  const lists = (listsResult.data ?? []) as ProfileList[];
  const filteredLogs =
    selectedStatus === "all"
      ? logs
      : logs.filter((log) => log.status === selectedStatus);
  const searchedLogs = filteredLogs.filter((log) => {
    const game = getLoggedGame(log);
    return !search || Boolean(game?.name.toLowerCase().includes(search.toLowerCase()));
  });
  const compareByRecent = (a: ProfileLog, b: ProfileLog) =>
    new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  const visibleLogs = [...searchedLogs].sort((a, b) => {
    if (selectedSort === "rating" || selectedSort === "rating-asc") {
      if (a.rating === null) return b.rating === null ? compareByRecent(a, b) : 1;
      if (b.rating === null) return -1;
      const ratingDifference = Number(a.rating) - Number(b.rating);
      return (
        (selectedSort === "rating" ? -ratingDifference : ratingDifference) ||
        compareByRecent(a, b)
      );
    }

    if (selectedSort === "name") {
      const aGame = getLoggedGame(a);
      const bGame = getLoggedGame(b);
      if (!aGame) return bGame ? 1 : compareByRecent(a, b);
      if (!bGame) return -1;
      return (
        aGame.name.localeCompare(bGame.name, undefined, { sensitivity: "base" }) ||
        compareByRecent(a, b)
      );
    }

    return compareByRecent(a, b);
  });
  const playedCount = logs.filter((log) => log.status === "played").length;
  const playingCount = logs.filter((log) => log.status === "playing").length;
  const backlogCount = logs.filter((log) => log.status === "backlog").length;
  const wishlistCount = logs.filter((log) => log.status === "wishlist").length;
  const droppedCount = logs.filter((log) => log.status === "dropped").length;
  const joinedDate = new Intl.DateTimeFormat("en", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(profile.created_at));

  return (
    <main className="catalog-shell profile-shell">
      <section className="profile-header" aria-labelledby="profile-username">
        <div className="profile-avatar" aria-hidden="true">
          {profile.username.slice(0, 1).toUpperCase()}
        </div>
        <div className="profile-intro">
          <p className="eyebrow">Player profile</p>
          <h1 id="profile-username">{profile.username}</h1>
          <p className="profile-joined">Joined {joinedDate}</p>
        </div>
      </section>

      <dl className="profile-stats" aria-label="Game library counts">
        <div>
          <dt>Played</dt>
          <dd>{playedCount}</dd>
        </div>
        <div>
          <dt>Playing</dt>
          <dd>{playingCount}</dd>
        </div>
        <div>
          <dt>Backlogged</dt>
          <dd>{backlogCount}</dd>
        </div>
        <div>
          <dt>Wishlist</dt>
          <dd>{wishlistCount}</dd>
        </div>
        <div>
          <dt>Dropped</dt>
          <dd>{droppedCount}</dd>
        </div>
      </dl>

      <section className="profile-lists" aria-labelledby="profile-lists-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Collections</p>
            <h2 id="profile-lists-heading">Lists</h2>
          </div>
          <span className="result-count">
            {lists.length} {lists.length === 1 ? "LIST" : "LISTS"}
          </span>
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
          <p className="no-reviews">No lists yet.</p>
        )}
      </section>

      <section className="profile-games" aria-labelledby="profile-games-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Game Log</p>
          </div>
          <span className="result-count">
            {visibleLogs.length} {visibleLogs.length === 1 ? "GAME" : "GAMES"}
          </span>
        </div>
        <nav className="profile-status-tabs" aria-label="Filter games by status">
          {PROFILE_STATUSES.map((status) => {
            return (
              <Link
                key={status.value}
                href={getProfileHref(profile.username, status.value, selectedSort, search)}
                aria-current={selectedStatus === status.value ? "page" : undefined}
              >
                {status.label}
              </Link>
            );
          })}
        </nav>
        <form method="get" className="collection-search-form profile-game-search-form" role="search">
          <input
            type="search"
            name="q"
            aria-label="Search games in this profile"
            placeholder="Search game logs..."
            defaultValue={search}
          />
          {selectedStatus !== "all" ? (
            <input type="hidden" name="status" value={selectedStatus} />
          ) : null}
          {selectedSort !== "recent" ? (
            <input type="hidden" name="sort" value={selectedSort} />
          ) : null}
          <button type="submit">Search</button>
          {search ? (
            <Link
              className="collection-clear-link"
              href={getProfileHref(profile.username, selectedStatus, selectedSort, "")}
            >
              Clear
            </Link>
          ) : null}
        </form>
        <div className="profile-sort-controls">
          <span className="profile-sort-label">Sort by</span>
          <nav className="profile-sort-options" aria-label="Sort games">
            {PROFILE_SORTS.map((sort) => (
              <Link
                key={sort.value}
                href={getProfileHref(profile.username, selectedStatus, sort.value, search)}
                aria-current={selectedSort === sort.value ? "page" : undefined}
              >
                {sort.label}
              </Link>
            ))}
          </nav>
        </div>
        {visibleLogs.length ? (
          <div className="game-grid">
            {visibleLogs.map((log, index) => {
              const game = getLoggedGame(log);
              if (!game) return null;

              const coverImage = getIgdbCoverImageUrl(game.cover_url);
              return (
                <Link
                  className="game-card"
                  href={`/games/${game.igdb_id}`}
                  key={`${game.igdb_id}-${index}`}
                >
                  <div className="cover-frame">
                    <span className={`profile-game-status profile-game-status--${log.status}`}>
                      {log.status === "backlog"
                        ? "Backlog"
                        : log.status.charAt(0).toUpperCase() + log.status.slice(1)}
                    </span>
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
                  {log.rating !== null ? (
                    <p className="profile-game-rating">
                      {Number(log.rating).toFixed(1)} / 5
                    </p>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="no-reviews">
            {search
              ? `No games match “${search}”.`
              : selectedStatus === "all"
                ? "No games logged yet."
                : `No ${selectedStatus} games yet.`}
          </p>
        )}
      </section>
    </main>
  );
}

export default function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{
    status?: string | string[];
    sort?: string | string[];
    q?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<ProfileLoading />}>
      <ProfileDetails params={params} searchParams={searchParams} />
    </Suspense>
  );
}
