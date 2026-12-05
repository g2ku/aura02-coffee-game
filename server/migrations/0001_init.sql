-- Игроки. Время — в секундах Unix.
CREATE TABLE players (
  tg_id         INTEGER PRIMARY KEY,
  name          TEXT    NOT NULL DEFAULT '',
  first_sync    INTEGER,                      -- первый заход в игру (NULL — только написал боту)
  last_seen     INTEGER NOT NULL DEFAULT 0,
  level         INTEGER NOT NULL DEFAULT 1,
  branches      INTEGER NOT NULL DEFAULT 0,
  tz            INTEGER NOT NULL DEFAULT 300, -- сдвиг от UTC в минутах
  can_write     INTEGER NOT NULL DEFAULT 0,   -- бот может писать в личку
  remind        INTEGER,                      -- NULL — как разрешено Telegram, 0 — выключено, 1 — включено
  last_reminded INTEGER NOT NULL DEFAULT 0,
  unanswered    INTEGER NOT NULL DEFAULT 0,   -- напоминаний подряд без захода в игру
  share         INTEGER NOT NULL DEFAULT 0,   -- согласен участвовать в таблице друзей
  stars         INTEGER NOT NULL DEFAULT 0,
  best_day      INTEGER NOT NULL DEFAULT 0,
  best_combo    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX players_remind ON players (last_seen, last_reminded);

-- Кто в каком чате открывал игру (chat_instance из подписанного initData)
CREATE TABLE members (
  chat    TEXT    NOT NULL,
  tg_id   INTEGER NOT NULL,
  seen_at INTEGER NOT NULL,
  PRIMARY KEY (chat, tg_id)
);
CREATE INDEX members_user ON members (tg_id, seen_at);

-- Приглашения: один на приглашённый аккаунт навсегда
CREATE TABLE referrals (
  invitee     INTEGER PRIMARY KEY,
  inviter     INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  done_at     INTEGER,                   -- друг дошёл до 3-го уровня
  got_invitee INTEGER NOT NULL DEFAULT 0, -- награда забрана
  got_inviter INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX referrals_inviter ON referrals (inviter, created_at);
