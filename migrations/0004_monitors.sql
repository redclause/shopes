CREATE TABLE IF NOT EXISTS project_monitors (
 owner TEXT NOT NULL, project TEXT NOT NULL, id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('rank','product','link','page')),
 target TEXT NOT NULL, due INTEGER NOT NULL, revision TEXT NOT NULL,
 last_check INTEGER, issue TEXT, history TEXT NOT NULL DEFAULT '[]',
 PRIMARY KEY(owner,project,id), UNIQUE(owner,project,kind,target),
 FOREIGN KEY(owner,project) REFERENCES projects(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS monitor_due ON project_monitors(due) WHERE due>0;
