const {
  EmbedBuilder
} = require("discord.js");

const db = require("./db");

/* =========================
   RECORD MESSAGE
========================= */

async function recordMessage(
  guildId,
  userId
) {

  db.recordAnalytics(
    guildId,
    "message",
    userId
  );

}

/* =========================
   MEMBER JOIN
========================= */

async function recordMemberJoin(
  guildId,
  userId
) {

  db.recordAnalytics(
    guildId,
    "member_join",
    userId
  );

}

/* =========================
   MEMBER LEAVE
========================= */

async function recordMemberLeave(
  guildId,
  userId
) {

  db.recordAnalytics(
    guildId,
    "member_leave",
    userId
  );

}

/* =========================
   TOP USERS
========================= */

function formatTopUsers(
  users
) {

  if (!users.length) {

    return "No message activity recorded yet.";

  }

  return users
    .map(
      (entry, index) =>
        `${index + 1}. <@${entry.user_id}> — **${entry.count}** messages`
    )
    .join("\n");

}

/* =========================
   ANALYTICS COMMAND
========================= */

async function handle(
  interaction
) {

  const subcommand =
    interaction.options.getSubcommand();

  const guild =
    interaction.guild;

  const since =
    subcommand === "weekly"

      ? Date.now() -
        7 * 24 * 60 * 60 * 1000

      : Date.now() -
        30 * 24 * 60 * 60 * 1000;

  const data =
    db.getAnalytics(
      guild.id,
      since
    );

  const period =
    subcommand === "weekly"
      ? "Last 7 days"
      : "Last 30 days";

  const tickets =
    data.tickets || {
      total: 0,
      open: 0,
      closed: 0
    };

  const embed =
    new EmbedBuilder()

      .setTitle(
        "📊 Glaze Analytics"
      )

      .setDescription(
        `**${guild.name}** — ${period}`
      )

      .addFields(

        {
          name: "💬 Messages",
          value:
            String(
              data.messages
            ),
          inline: true
        },

        {
          name: "🔥 Active Members",
          value:
            String(
              data.activeUsers
            ),
          inline: true
        },

        {
          name: "📈 Member Joins",
          value:
            String(
              data.joins
            ),
          inline: true
        },

        {
          name: "📉 Member Leaves",
          value:
            String(
              data.leaves
            ),
          inline: true
        },

        {
          name: "🎫 Tickets",
          value:
            `Total: **${tickets.total || 0}**\n` +
            `Open: **${tickets.open || 0}**\n` +
            `Closed: **${tickets.closed || 0}**`,
          inline: true
        },

        {
          name:
            "🏆 Top Message Activity",
          value:
            formatTopUsers(
              data.topUsers
            ),
          inline: false
        }

      )

      .setFooter({
        text:
          "Glaze Bot Analytics"
      })

      .setTimestamp();

  if (
    data.messagesByDay.length
  ) {

    const recent =
      data.messagesByDay
        .slice(-7)
        .map(
          row =>
            `**${row.day}** — ${row.count}`
        )
        .join("\n");

    embed.addFields({

      name:
        "📅 Messages by Day",

      value:
        recent.slice(
          0,
          1024
        ),

      inline: false

    });

  }

  return interaction.reply({

    embeds: [
      embed
    ],

    ephemeral: true

  });

}

/* =========================
   EXPORTS
========================= */

module.exports = {

  handle,

  recordMessage,

  recordMemberJoin,

  recordMemberLeave

};
