CREATE TABLE IF NOT EXISTS observations (
 owner TEXT NOT NULL, project TEXT NOT NULL, id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('product','links','list')),
 saved INTEGER NOT NULL, payload TEXT NOT NULL,
 PRIMARY KEY(owner,project,id),
 FOREIGN KEY(owner,project) REFERENCES projects(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS observation_history ON observations(owner,project,kind,saved DESC,id DESC);
