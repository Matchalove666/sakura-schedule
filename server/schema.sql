-- 樱花课程表 · 同步后端（Cloudflare D1）
-- 只存哈希与密文：服务端拿不到密码，也解不开课表。
-- 部署：wrangler d1 execute sakura-sync --file=./schema.sql --remote

CREATE TABLE IF NOT EXISTS users (
  name            TEXT PRIMARY KEY,          -- 用户名（小写归一）
  verifier        TEXT NOT NULL,             -- sha256(authKey) 的 hex
  salt            TEXT NOT NULL,             -- 派生用盐，明文
  recovery        TEXT NOT NULL,             -- sha256(恢复码) 的 hex
  key_wrap        TEXT NOT NULL,             -- 用恢复码加密后的 encKey（base64）
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,              -- sha256(token) 的 hex
  name        TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS backups (
  name        TEXT PRIMARY KEY,
  rev         INTEGER NOT NULL DEFAULT 0,
  blob        TEXT NOT NULL,                 -- AES-GCM 密文（base64）
  size        INTEGER NOT NULL DEFAULT 0,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS attempts (
  key       TEXT PRIMARY KEY,
  n         INTEGER NOT NULL DEFAULT 0,
  reset_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_name ON sessions(name);
CREATE INDEX IF NOT EXISTS idx_sessions_exp  ON sessions(expires_at);
