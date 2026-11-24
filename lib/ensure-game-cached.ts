import "server-only";

import { queryIgdb } from "@/lib/igdb";
import { getIgdbCoverImageUrl } from "@/lib/igdb-image";
import { createClient } from "@/lib/supabase/server";

type IgdbGame = {
  id: number;
  name: string;
  cover?: { url?: string | null } | null;
};

export async function ensureGameCached(igdbId: number): Promise<void> {
  if (!Number.isSafeInteger(igdbId) || igdbId <= 0) {
    throw new Error("Invalid IGDB game ID.");
  }

  const games = await queryIgdb<IgdbGame>(
    "games",
    `where id = ${igdbId}; fields id, name, cover.url; limit 1;`,
  );
  const game = games[0];
  if (!game || game.id !== igdbId || !game.name) {
    throw new Error("This game could not be found in IGDB.");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("games").upsert(
    {
      igdb_id: game.id,
      name: game.name,
      cover_url: getIgdbCoverImageUrl(game.cover?.url),
    },
    { onConflict: "igdb_id", ignoreDuplicates: true },
  );

  if (error) throw error;
}
