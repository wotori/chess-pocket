CREATE TABLE access (digest TEXT PRIMARY KEY NOT NULL, owner TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX access_owner ON access(owner,kind);
--> statement-breakpoint
CREATE TABLE study (owner TEXT NOT NULL, game INTEGER NOT NULL, ply INTEGER NOT NULL, total INTEGER NOT NULL, completed INTEGER NOT NULL, updated INTEGER NOT NULL, title TEXT NOT NULL, result TEXT NOT NULL, moves TEXT NOT NULL, PRIMARY KEY(owner,game));
--> statement-breakpoint
CREATE INDEX latest ON study(owner,updated);
