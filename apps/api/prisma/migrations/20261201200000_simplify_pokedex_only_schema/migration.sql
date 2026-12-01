-- Drop unused game tables, enums, and Trainer game columns
DROP TABLE IF EXISTS "PokemonTeamMember";
DROP TABLE IF EXISTS "PokemonTeam";
DROP TABLE IF EXISTS "ArcadeSaveState";
DROP TABLE IF EXISTS "ArcadeRom";
DROP TABLE IF EXISTS "MinigameScore";
DROP TABLE IF EXISTS "BattleMatch";
DROP TYPE IF EXISTS "ArcadeConsole";
DROP TYPE IF EXISTS "BattleMode";
DROP TYPE IF EXISTS "BattleStatus";
DROP INDEX IF EXISTS "Trainer_eloRating_id_idx";
ALTER TABLE "Trainer"
  DROP COLUMN IF EXISTS "avatarConfig",
  DROP COLUMN IF EXISTS "lastMapId",
  DROP COLUMN IF EXISTS "lastX",
  DROP COLUMN IF EXISTS "lastY",
  DROP COLUMN IF EXISTS "badgesCount",
  DROP COLUMN IF EXISTS "eloRating";
