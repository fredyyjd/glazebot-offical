const {
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits
} = require("discord.js");

const SUPPORT_GUILD_ID = "1542698709546963077";
const LOG_CHANNEL_NAME = "server-wide-logs";

async function getLogChannel(client) {
  try {
    const guild = await client.guilds.fetch(SUPPORT_GUILD_ID);

    if (!guild) {
      console.error("[LOGGER] Support server not found.");
      return null;
    }

    await guild.channels.fetch();

    let channel = guild.channels.cache.find(
      c =>
        c.name === LOG_CHANNEL_NAME &&
        c.type === ChannelType.GuildText
    );

    if (channel) {
      return channel;
    }

    const botMember =
      guild.members.me ||
      await guild.members
        .fetch(client.user.id)
        .catch(() => null);

    if (
      botMember &&
      !botMember.permissions.has(
        PermissionFlagsBits.ManageChannels
      )
    ) {
      console.error(
        "[LOGGER] Bot needs Manage Channels in the support server."
      );

      return null;
    }

    channel = await guild.channels.create({
      name: LOG_CHANNEL_NAME,
      type: ChannelType.GuildText,
      topic:
        "Server-wide logs for the Glaze ticket bot.",
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [
            PermissionFlagsBits.ViewChannel
          ]
        },
        {
          id: client.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.EmbedLinks,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.ReadMessageHistory
          ]
        }
      ]
    });

    console.log(
      `[LOGGER] Created #${LOG_CHANNEL_NAME} in the support server.`
    );

    return channel;

  } catch (error) {
    console.error(
      "[LOGGER] Failed to get/create log channel:",
      error
    );

    return null;
  }
}

async function sendLog(client, embed, files = []) {
  try {
    const channel = await getLogChannel(client);

    if (!channel) {
      return false;
    }

    await channel.send({
      embeds: [embed],
      files
    });

    return true;

  } catch (error) {
    console.error(
      "[LOGGER] Failed to send log:",
      error
    );

    return false;
  }
}

async function logTicketOpen(client, data) {
  const embed = new EmbedBuilder()
    .setTitle("🎫 Ticket Opened")
    .addFields(
      {
        name: "Server",
        value:
          `${data.guildName || "Unknown"}\n` +
          `\`${data.guildId || "Unknown"}\``,
        inline: true
      },
      {
        name: "User",
        value:
          `${data.userMention || "Unknown"}\n` +
          `\`${data.userId || "Unknown"}\``,
        inline: true
      },
      {
        name: "Ticket",
        value:
          data.channelMention ||
          data.channelName ||
          "Unknown",
        inline: true
      },
      {
        name: "Ticket Type",
        value:
          data.ticketType ||
          "Unknown",
        inline: true
      },
      {
        name: "Category",
        value:
          data.categoryName ||
          "No category",
        inline: true
      }
    )
    .setTimestamp()
    .setFooter({
      text: "dc in bio"
    });

  return sendLog(client, embed);
}

async function logTicketClose(
  client,
  data,
  transcriptFile = null
) {
  const embed = new EmbedBuilder()
    .setTitle("🔒 Ticket Closed")
    .addFields(
      {
        name: "Server",
        value:
          `${data.guildName || "Unknown"}\n` +
          `\`${data.guildId || "Unknown"}\``,
        inline: true
      },
      {
        name: "User",
        value:
          `${data.userMention || "Unknown"}\n` +
          `\`${data.userId || "Unknown"}\``,
        inline: true
      },
      {
        name: "Closed By",
        value:
          `${data.closedByMention || "Unknown"}\n` +
          `\`${data.closedById || "Unknown"}\``,
        inline: true
      },
      {
        name: "Ticket",
        value:
          data.channelName ||
          "Unknown",
        inline: true
      },
      {
        name: "Ticket Type",
        value:
          data.ticketType ||
          "Unknown",
        inline: true
      }
    )
    .setTimestamp()
    .setFooter({
      text: "dc in bio"
    });

  const files = [];

  if (transcriptFile) {
    files.push(transcriptFile);
  }

  return sendLog(
    client,
    embed,
    files
  );
}

module.exports = {
  SUPPORT_GUILD_ID,
  LOG_CHANNEL_NAME,
  getLogChannel,
  sendLog,
  logTicketOpen,
  logTicketClose
};
