CREATE TABLE users (
  id TEXT PRIMARY KEY,
  telegram_chat_id TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  ticker TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  UNIQUE (user_id, ticker, timeframe),
  FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE signals (
  id TEXT PRIMARY KEY,
  ticker TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  direction TEXT NOT NULL,
  summary TEXT NOT NULL,
  emitted_at INTEGER NOT NULL
);
