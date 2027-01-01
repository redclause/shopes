CREATE TABLE IF NOT EXISTS integrations (
 owner TEXT NOT NULL, service TEXT NOT NULL CHECK(service IN ('search','ads')),
 sealed TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(owner,service)
);
CREATE TABLE IF NOT EXISTS service_limits (
 owner TEXT NOT NULL, service TEXT NOT NULL, minute INTEGER NOT NULL, uses INTEGER NOT NULL, PRIMARY KEY(owner,service)
);
CREATE TABLE IF NOT EXISTS catalog_preferences (
 owner TEXT PRIMARY KEY, catalog TEXT NOT NULL
);
