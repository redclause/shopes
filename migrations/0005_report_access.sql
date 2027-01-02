CREATE TABLE IF NOT EXISTS report_access (
 owner TEXT NOT NULL, project TEXT NOT NULL, viewer TEXT NOT NULL,
 label TEXT NOT NULL, expires INTEGER NOT NULL,
 PRIMARY KEY(owner,project,viewer),
 FOREIGN KEY(owner,project) REFERENCES projects(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS viewer_reports ON report_access(viewer,expires DESC);
