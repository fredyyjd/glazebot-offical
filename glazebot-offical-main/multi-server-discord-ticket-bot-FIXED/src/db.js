const Database = require("better-sqlite3");

const db = new Database("tickets.sqlite");

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS guild_configs (
  guild_id TEXT PRIMARY KEY,
  panel_channel_id TEXT,
  panel_message_id TEXT,
  panel_title TEXT NOT NULL,
  panel_description TEXT NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('buttons','dropdown')),
  transcript_role_id TEXT,
  transcript_channel_id TEXT,
  max_open_tickets INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS panel_options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  label TEXT NOT NULL,
  emoji TEXT,
  style INTEGER NOT NULL DEFAULT 1,
  category_id TEXT,
  FOREIGN KEY(guild_id)
    REFERENCES guild_configs(guild_id)
    ON DELETE CASCADE,
  UNIQUE(guild_id, position)
);

CREATE TABLE IF NOT EXISTS tickets (
  channel_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  option_id INTEGER,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  closed_at INTEGER,
  FOREIGN KEY(guild_id)
    REFERENCES guild_configs(guild_id)
    ON DELETE CASCADE,
  FOREIGN KEY(option_id)
    REFERENCES panel_options(id)
    ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS backups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  type TEXT NOT NULL,
  user_id TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_backups_guild
ON backups(guild_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_analytics_guild_time
ON analytics_events(guild_id, created_at);

CREATE INDEX IF NOT EXISTS idx_analytics_type
ON analytics_events(guild_id, type, created_at);
`);

const queries = {

  getConfig: db.prepare(
    "SELECT * FROM guild_configs WHERE guild_id = ?"
  ),

  deleteOptions: db.prepare(
    "DELETE FROM panel_options WHERE guild_id = ?"
  ),

  insertOption: db.prepare(`
    INSERT INTO panel_options
      (
        guild_id,
        position,
        label,
        emoji,
        style,
        category_id
      )
    VALUES (?, ?, ?, ?, ?, ?)
  `),

  getOptions: db.prepare(`
    SELECT *
    FROM panel_options
    WHERE guild_id = ?
    ORDER BY position
  `),

  getOption: db.prepare(`
    SELECT *
    FROM panel_options
    WHERE id = ?
      AND guild_id = ?
  `),

  upsertConfig: db.prepare(`
    INSERT INTO guild_configs
      (
        guild_id,
        panel_channel_id,
        panel_message_id,
        panel_title,
        panel_description,
        mode,
        transcript_role_id,
        transcript_channel_id,
        max_open_tickets,
        created_at,
        updated_at
      )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)

    ON CONFLICT(guild_id)
    DO UPDATE SET
      panel_channel_id =
        excluded.panel_channel_id,

      panel_message_id =
        excluded.panel_message_id,

      panel_title =
        excluded.panel_title,

      panel_description =
        excluded.panel_description,

      mode =
        excluded.mode,

      transcript_role_id =
        excluded.transcript_role_id,

      transcript_channel_id =
        excluded.transcript_channel_id,

      max_open_tickets =
        excluded.max_open_tickets,

      updated_at =
        excluded.updated_at
  `),

  countOpen: db.prepare(`
    SELECT COUNT(*) AS count
    FROM tickets
    WHERE guild_id = ?
      AND user_id = ?
      AND status = 'open'
  `),

  insertTicket: db.prepare(`
    INSERT INTO tickets
      (
        channel_id,
        guild_id,
        user_id,
        option_id,
        status,
        created_at
      )
    VALUES (?, ?, ?, ?, 'open', ?)
  `),

  getTicket: db.prepare(`
    SELECT *
    FROM tickets
    WHERE channel_id = ?
  `),

  closeTicket: db.prepare(`
    UPDATE tickets
    SET
      status = 'closed',
      closed_at = ?
    WHERE channel_id = ?
      AND status = 'open'
  `),

  getOpenByUser: db.prepare(`
    SELECT *
    FROM tickets
    WHERE guild_id = ?
      AND user_id = ?
      AND status = 'open'
  `),

  updatePanelMessage: db.prepare(`
    UPDATE guild_configs
    SET
      panel_channel_id = ?,
      panel_message_id = ?,
      updated_at = ?
    WHERE guild_id = ?
  `),

  insertBackup: db.prepare(`
    INSERT INTO backups
      (
        guild_id,
        name,
        data,
        created_at
      )
    VALUES (?, ?, ?, ?)
  `),

  getBackup: db.prepare(`
    SELECT *
    FROM backups
    WHERE id = ?
      AND guild_id = ?
  `),

  listBackups: db.prepare(`
    SELECT
      id,
      guild_id,
      name,
      created_at
    FROM backups
    WHERE guild_id = ?
    ORDER BY created_at DESC
  `),

  deleteBackup: db.prepare(`
    DELETE FROM backups
    WHERE id = ?
      AND guild_id = ?
  `),

  countBackups: db.prepare(`
    SELECT COUNT(*) AS count
    FROM backups
    WHERE guild_id = ?
  `),

  insertAnalytics: db.prepare(`
    INSERT INTO analytics_events
      (
        guild_id,
        type,
        user_id,
        created_at
      )
    VALUES (?, ?, ?, ?)
  `),

  countAnalytics: db.prepare(`
    SELECT COUNT(*) AS count
    FROM analytics_events
    WHERE guild_id = ?
      AND type = ?
      AND created_at >= ?
  `),

  uniqueUsers: db.prepare(`
    SELECT COUNT(DISTINCT user_id) AS count
    FROM analytics_events
    WHERE guild_id = ?
      AND type = 'message'
      AND user_id IS NOT NULL
      AND created_at >= ?
  `),

  memberJoins: db.prepare(`
    SELECT COUNT(*) AS count
    FROM analytics_events
    WHERE guild_id = ?
      AND type = 'member_join'
      AND created_at >= ?
  `),

  memberLeaves: db.prepare(`
    SELECT COUNT(*) AS count
    FROM analytics_events
    WHERE guild_id = ?
      AND type = 'member_leave'
      AND created_at >= ?
  `),

  topUsers: db.prepare(`
    SELECT
      user_id,
      COUNT(*) AS count
    FROM analytics_events
    WHERE guild_id = ?
      AND type = 'message'
      AND user_id IS NOT NULL
      AND created_at >= ?
    GROUP BY user_id
    ORDER BY count DESC
    LIMIT 5
  `),

  messagesByDay: db.prepare(`
    SELECT
      strftime(
        '%Y-%m-%d',
        created_at / 1000,
        'unixepoch'
      ) AS day,

      COUNT(*) AS count

    FROM analytics_events

    WHERE guild_id = ?
      AND type = 'message'
      AND created_at >= ?

    GROUP BY day
    ORDER BY day ASC
  `),

  ticketTotals: db.prepare(`
    SELECT
      COUNT(*) AS total,

      SUM(
        CASE
          WHEN status = 'open'
          THEN 1
          ELSE 0
        END
      ) AS open,

      SUM(
        CASE
          WHEN status = 'closed'
          THEN 1
          ELSE 0
        END
      ) AS closed

    FROM tickets

    WHERE guild_id = ?
  `)

};

function saveConfig(
  config,
  options
) {

  const now =
    Date.now();

  const tx =
    db.transaction(() => {

      queries.upsertConfig.run(
        config.guildId,
        config.panelChannelId,
        config.panelMessageId,
        config.title,
        config.description,
        config.mode,
        config.transcriptRoleId,
        config.transcriptChannelId,
        config.maxOpenTickets,
        now,
        now
      );

      queries.deleteOptions.run(
        config.guildId
      );

      for (
        const option of options
      ) {

        queries.insertOption.run(
          config.guildId,
          option.position,
          option.label,
          option.emoji || null,
          option.style,
          option.categoryId || null
        );

      }

    });

  tx();

}

module.exports = {

  getConfig:
    guildId =>
      queries.getConfig.get(
        guildId
      ),

  getOptions:
    guildId =>
      queries.getOptions.all(
        guildId
      ),

  getOption:
    (id, guildId) =>
      queries.getOption.get(
        id,
        guildId
      ),

  saveConfig,

  countOpen:
    (guildId, userId) =>
      queries.countOpen.get(
        guildId,
        userId
      ).count,

  insertTicket:
    (
      channelId,
      guildId,
      userId,
      optionId
    ) =>
      queries.insertTicket.run(
        channelId,
        guildId,
        userId,
        optionId,
        Date.now()
      ),

  getTicket:
    channelId =>
      queries.getTicket.get(
        channelId
      ),

  closeTicket:
    channelId =>
      queries.closeTicket.run(
        Date.now(),
        channelId
      ),

  getOpenByUser:
    (guildId, userId) =>
      queries.getOpenByUser.all(
        guildId,
        userId
      ),

  updatePanelMessage:
    (
      guildId,
      messageId,
      channelId
    ) =>
      queries.updatePanelMessage.run(
        channelId,
        messageId,
        Date.now(),
        guildId
      ),

  /* =========================
     BACKUPS
  ========================= */

  createBackup:
    (
      guildId,
      name,
      data
    ) =>
      queries.insertBackup.run(
        guildId,
        name,
        JSON.stringify(data),
        Date.now()
      ).lastInsertRowid,

  getBackup:
    (
      id,
      guildId
    ) => {

      const row =
        queries.getBackup.get(
          id,
          guildId
        );

      if (!row) {
        return null;
      }

      return {
        ...row,
        data: JSON.parse(row.data)
      };

    },

  listBackups:
    guildId =>
      queries.listBackups.all(
        guildId
      ),

  deleteBackup:
    (
      id,
      guildId
    ) =>
      queries.deleteBackup.run(
        id,
        guildId
      ),

  countBackups:
    guildId =>
      queries.countBackups.get(
        guildId
      ).count,

  /* =========================
     ANALYTICS
  ========================= */

  recordAnalytics:
    (
      guildId,
      type,
      userId = null
    ) =>
      queries.insertAnalytics.run(
        guildId,
        type,
        userId,
        Date.now()
      ),

  getAnalytics:
    (
      guildId,
      since
    ) => ({

      messages:
        queries.countAnalytics.get(
          guildId,
          "message",
          since
        ).count,

      activeUsers:
        queries.uniqueUsers.get(
          guildId,
          since
        ).count,

      joins:
        queries.memberJoins.get(
          guildId,
          since
        ).count,

      leaves:
        queries.memberLeaves.get(
          guildId,
          since
        ).count,

      topUsers:
        queries.topUsers.all(
          guildId,
          since
        ),

      messagesByDay:
        queries.messagesByDay.all(
          guildId,
          since
        ),

      tickets:
        queries.ticketTotals.get(
          guildId
        )

    })

};
