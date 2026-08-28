```js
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

/* =========================
   APPLICATIONS
========================= */

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  destination_channel_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS application_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  question TEXT NOT NULL,
  answer_type TEXT NOT NULL CHECK(answer_type IN ('sentence','selection')),
  options TEXT,
  FOREIGN KEY(application_id)
    REFERENCES applications(id)
    ON DELETE CASCADE,
  UNIQUE(application_id, position)
);
`);

const queries = {
  /* =========================
     TICKETS
  ========================= */

  getConfig: db.prepare(
    "SELECT * FROM guild_configs WHERE guild_id = ?"
  ),

  deleteOptions: db.prepare(
    "DELETE FROM panel_options WHERE guild_id = ?"
  ),

  insertOption: db.prepare(`
    INSERT INTO panel_options
      (guild_id, position, label, emoji, style, category_id)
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
    WHERE id = ? AND guild_id = ?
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
      panel_channel_id = excluded.panel_channel_id,
      panel_message_id = excluded.panel_message_id,
      panel_title = excluded.panel_title,
      panel_description = excluded.panel_description,
      mode = excluded.mode,
      transcript_role_id = excluded.transcript_role_id,
      transcript_channel_id = excluded.transcript_channel_id,
      max_open_tickets = excluded.max_open_tickets,
      updated_at = excluded.updated_at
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
    SET status = 'closed',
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

  /* =========================
     APPLICATIONS
  ========================= */

  insertApplication: db.prepare(`
    INSERT INTO applications
      (
        guild_id,
        name,
        description,
        destination_channel_id,
        created_at
      )
    VALUES (?, ?, ?, ?, ?)
  `),

  getApplication: db.prepare(`
    SELECT *
    FROM applications
    WHERE id = ?
      AND guild_id = ?
  `),

  getApplicationQuestions: db.prepare(`
    SELECT *
    FROM application_questions
    WHERE application_id = ?
    ORDER BY position
  `),

  insertApplicationQuestion: db.prepare(`
    INSERT INTO application_questions
      (
        application_id,
        position,
        question,
        answer_type,
        options
      )
    VALUES (?, ?, ?, ?, ?)
  `)
};


/* =========================
   SAVE TICKET CONFIG
========================= */

function saveConfig(config, options) {
  const now = Date.now();

  const tx = db.transaction(() => {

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

    for (const option of options) {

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


/* =========================
   CREATE APPLICATION
========================= */

function createApplication({
  guildId,
  name,
  description,
  destinationChannelId,
  questions
}) {

  const now = Date.now();

  const create = db.transaction(() => {

    const result =
      queries.insertApplication.run(
        guildId,
        name,
        description || "",
        destinationChannelId,
        now
      );

    const applicationId =
      result.lastInsertRowid;

    for (
      let i = 0;
      i < questions.length;
      i++
    ) {

      const question =
        questions[i];

      queries.insertApplicationQuestion.run(
        applicationId,
        i + 1,
        question.question,
        question.answerType,
        question.answerType === "selection"
          ? JSON.stringify(question.options || [])
          : null
      );

    }

    return applicationId;
  });

  return create();
}


/* =========================
   GET APPLICATION
========================= */

function getApplication(
  applicationId,
  guildId
) {

  const application =
    queries.getApplication.get(
      applicationId,
      guildId
    );

  if (!application) {
    return null;
  }

  const questions =
    queries.getApplicationQuestions.all(
      applicationId
    );

  return {
    ...application,

    questions: questions.map(
      question => ({
        id: question.id,
        position: question.position,
        question: question.question,
        answerType: question.answer_type,

        options:
          question.options
            ? JSON.parse(question.options)
            : []
      })
    )
  };
}


/* =========================
   EXPORTS
========================= */

module.exports = {

  /* Tickets */

  getConfig:
    guildId =>
      queries.getConfig.get(guildId),

  getOptions:
    guildId =>
      queries.getOptions.all(guildId),

  getOption:
    (id, guildId) =>
      queries.getOption.get(id, guildId),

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
      queries.getTicket.get(channelId),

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

  /* Applications */

  createApplication,

  getApplication

};
```
