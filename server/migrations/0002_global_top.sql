-- Общий рейтинг всех игроков: престиж кофейни и ручное скрытие накрутчиков
ALTER TABLE players ADD COLUMN prestige INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN hidden   INTEGER NOT NULL DEFAULT 0; -- 1 — владелец убрал игрока из таблиц
CREATE INDEX players_top_prestige ON players (share, hidden, prestige DESC, tg_id);
CREATE INDEX players_top_stars    ON players (share, hidden, stars DESC, tg_id);
CREATE INDEX players_top_day      ON players (share, hidden, best_day DESC, tg_id);
CREATE INDEX players_top_combo    ON players (share, hidden, best_combo DESC, tg_id);
