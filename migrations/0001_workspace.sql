CREATE TABLE IF NOT EXISTS projects (
 owner TEXT NOT NULL, id TEXT NOT NULL, origin TEXT NOT NULL, name TEXT NOT NULL, market TEXT NOT NULL, language TEXT NOT NULL, created INTEGER NOT NULL,
 PRIMARY KEY(owner,id), UNIQUE(owner,origin)
);
CREATE TABLE IF NOT EXISTS snapshots (
 owner TEXT NOT NULL, project TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('audit','search')), saved INTEGER NOT NULL,
 rows INTEGER NOT NULL, score INTEGER, payload TEXT NOT NULL,
 PRIMARY KEY(owner,project,id), FOREIGN KEY(owner,project) REFERENCES projects(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS history ON snapshots(owner,project,kind,saved DESC,id DESC);
