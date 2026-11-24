import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logOut } from "./login/actions";
import HomeLink from "./home-link";

export function SiteHeaderFallback() {
  return (
    <header className="catalog-shell topbar">
      <div className="topbar-brand-actions">
        <HomeLink />
        <Link className="catalog-label profile-header-link" href="/lists">
          Lists
        </Link>
      </div>
      <span className="catalog-label" aria-hidden="true" />
    </header>
  );
}

export default async function SiteHeader() {
  await connection();

  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error && error.name !== "AuthSessionMissingError") throw error;

  const username =
    typeof user?.user_metadata.username === "string" && user.user_metadata.username.trim()
      ? user.user_metadata.username
      : "Account";

  return (
    <header className="catalog-shell topbar">
      <div className="topbar-brand-actions">
        <HomeLink />
        <Link className="catalog-label profile-header-link" href="/lists">
          Lists
        </Link>
      </div>
      {user ? (
        <div className="auth-header-actions">
          <Link className="catalog-label profile-header-link" href={`/u/${encodeURIComponent(username)}`}>
            {username}
          </Link>
          <form action={logOut}>
            <button className="logout-button" type="submit">Log out</button>
          </form>
        </div>
      ) : (
        <div className="auth-header-actions">
          <Link className="catalog-label login-link" href="/login">Log in</Link>
        </div>
      )}
    </header>
  );
}
