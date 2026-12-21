CREATE TABLE favorite (
  owner TEXT NOT NULL,
  game INTEGER NOT NULL,
  PRIMARY KEY(owner, game)
);
--> statement-breakpoint
CREATE TABLE education_export (
  owner TEXT PRIMARY KEY NOT NULL,
  capability TEXT NOT NULL,
  revision INTEGER NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0
);
