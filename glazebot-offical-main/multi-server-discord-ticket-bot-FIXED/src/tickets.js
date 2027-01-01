const {
  ActionRowBuilder,
  PermissionFlagsBits,
  ChannelType
} = require("discord.js");

const discordTranscripts = require("discord-html-transcripts");

const db = require("./db");

const {
  botEmbed,
  makeTicketButton
} = require("./utils");

const {
  logTicketOpen,
  logTicketClose
} = require("./logger");


async function openTicket(interaction, optionId) {
  try {

    // Make sure this is being used inside a server
    if (!interaction.guild) {
      return interaction.reply({
        content:
          "❌ Tickets can only be opened inside a server.",
        ephemeral: true
      });
    }

    // Get server configuration
    const config =
      db.getConfig(interaction.guildId);

    const option =
      db.getOption(
        optionId,
        interaction.guildId
      );

    if (!config || !option) {
      return interaction.reply({
        content:
          "❌ This ticket panel is not configured correctly.",
        ephemeral: true
      });
    }

    // Check how many tickets the user already has open
    const currentTickets =
      db.countOpen(
        interaction.guildId,
        interaction.user.id
      );

    if (
      currentTickets >=
      config.max_open_tickets
    ) {
      return interaction.reply({
        content:
          `❌ You already have the maximum of **${config.max_open_tickets}** ` +
          `open ticket${config.max_open_tickets === 1 ? "" : "s"}.`,
        ephemeral: true
      });
    }

    // Get bot member
    const botMember =
      interaction.guild.members.me ||
      await interaction.guild.members
        .fetch(interaction.client.user.id);

    if (!botMember) {
      return interaction.reply({
        content:
          "❌ I couldn't find my bot member in this server.",
        ephemeral: true
      });
    }

    // Required permissions
    const requiredPermissions = [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.ReadMessageHistory,
      PermissionFlagsBits.ManageChannels,
      PermissionFlagsBits.AttachFiles
    ];

    const missingPermissions =
      requiredPermissions.filter(
        permission =>
          !botMember.permissions.has(
            permission
          )
      );

    if (missingPermissions.length > 0) {
      return interaction.reply({
        content:
          "❌ I am missing the permissions required to create tickets.\n\n" +
          "Please make sure I have:\n" +
          "• View Channels\n" +
          "• Send Messages\n" +
          "• Read Message History\n" +
          "• Manage Channels\n" +
          "• Attach Files",
        ephemeral: true
      });
    }

    /*
     * Defer before creating the channel.
     */
    await interaction.deferReply({
      ephemeral: true
    });

    // Safe username
    const username =
      interaction.user.username
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "-")
        .replace(/-+/g, "-")
        .slice(0, 20) ||
      "user";

    const randomNumber =
      Math.floor(
        10000 +
        Math.random() * 90000
      );

    const channelName =
      `ticket-${username}-${randomNumber}`;

    // Ticket permissions
    const permissionOverwrites = [
      {
        id:
          interaction.guild.roles
            .everyone.id,

        deny: [
          PermissionFlagsBits.ViewChannel
        ]
      },

      // Ticket owner
      {
        id: interaction.user.id,

        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles
        ]
      },

      // Bot
      {
        id: interaction.client.user.id,

        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.ManageMessages,
          PermissionFlagsBits.AttachFiles
        ]
      }
    ];

    // Staff role
    if (config.transcript_role_id) {

      const staffRole =
        await interaction.guild.roles
          .fetch(
            config.transcript_role_id
          )
          .catch(() => null);

      if (staffRole) {

        permissionOverwrites.push({
          id: staffRole.id,

          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles
          ]
        });

      }
    }

    // Category
    let parentCategory = null;

    if (option.category_id) {

      const category =
        await interaction.guild.channels
          .fetch(option.category_id)
          .catch(() => null);

      if (
        category &&
        category.type ===
          ChannelType.GuildCategory
      ) {
        parentCategory =
          category.id;
      }
    }

    // Create ticket channel
    const channelOptions = {
      name: channelName,

      type: ChannelType.GuildText,

      permissionOverwrites,

      topic:
        `Ticket for ${interaction.user.tag} | ` +
        `Type: ${option.label}`
    };

    if (parentCategory) {
      channelOptions.parent =
        parentCategory;
    }

    const ticketChannel =
      await interaction.guild.channels.create(
        channelOptions
      );

    // Save ticket
    db.insertTicket(
      ticketChannel.id,
      interaction.guildId,
      interaction.user.id,
      option.id
    );

    // Ticket embed
    const ticketEmbed =
      botEmbed({
        title:
          `${option.emoji || "🎫"} ${option.label}`,

        description:
          `Welcome ${interaction.user}!\n\n` +
          `A member of the support team will help you shortly.\n\n` +
          `When you are finished, click the **Close Ticket** button below.`
      });

    // Staff mention
    let staffMention = "";

    if (config.transcript_role_id) {

      const staffRole =
        await interaction.guild.roles
          .fetch(
            config.transcript_role_id
          )
          .catch(() => null);

      if (staffRole) {
        staffMention =
          `<@&${staffRole.id}>`;
      }
    }

    // Send ticket message
    await ticketChannel.send({
      content:
        `${interaction.user}` +
        `${staffMention ? ` ${staffMention}` : ""}`,

      embeds: [
        ticketEmbed
      ],

      components: [
        new ActionRowBuilder()
          .addComponents(
            makeTicketButton()
          )
      ]
    });

    // Get category name for logging
    let categoryName =
      "No category";

    if (parentCategory) {

      const category =
        await interaction.guild.channels
          .fetch(parentCategory)
          .catch(() => null);

      if (category) {
        categoryName =
          category.name;
      }
    }

    /*
     * CENTRAL SERVER-WIDE LOG
     *
     * This is intentionally NOT awaited.
     * If the support server logger has an issue,
     * the user's ticket still gets created normally.
     */
    logTicketOpen(
      interaction.client,
      {
        guildName:
          interaction.guild.name,

        guildId:
          interaction.guild.id,

        userMention:
          `${interaction.user}`,

        userId:
          interaction.user.id,

        channelMention:
          `${ticketChannel}`,

        channelName:
          ticketChannel.name,

        ticketType:
          option.label,

        categoryName
      }
    ).catch(error => {
      console.error(
        "[LOGGER] Ticket open logging failed:",
        error
      );
    });

    // Tell user
    await interaction.editReply({
      content:
        `✅ Your ticket has been created: ${ticketChannel}`
    });

  } catch (error) {

    console.error(
      "===================================="
    );

    console.error(
      "TICKET CREATION ERROR"
    );

    console.error(error);

    console.error(
      "===================================="
    );

    if (
      interaction.deferred ||
      interaction.replied
    ) {

      await interaction
        .editReply({
          content:
            "❌ I couldn't create your ticket.\n\n" +
            `**Error:** ${error?.message || "Unknown error"}`
        })
        .catch(() => {});

    } else {

      await interaction
        .reply({
          content:
            "❌ I couldn't create your ticket.\n\n" +
            `**Error:** ${error?.message || "Unknown error"}`,

          ephemeral: true
        })
        .catch(() => {});
    }
  }
}


async function closeTicket(interaction) {

  try {

    if (!interaction.guild) {

      return interaction.reply({
        content:
          "❌ This can only be used inside a server.",

        ephemeral: true
      });
    }

    // Get ticket
    const ticket =
      db.getTicket(
        interaction.channelId
      );

    if (
      !ticket ||
      ticket.status !== "open"
    ) {

      return interaction.reply({
        content:
          "❌ This channel is not an open ticket.",

        ephemeral: true
      });
    }

    const config =
      db.getConfig(
        interaction.guildId
      );

    const isOwner =
      ticket.user_id ===
      interaction.user.id;

    const isStaff =
      config?.transcript_role_id &&
      interaction.member.roles.cache.has(
        config.transcript_role_id
      );

    const canManage =
      interaction.member.permissions.has(
        PermissionFlagsBits.ManageChannels
      );

    if (
      !isOwner &&
      !isStaff &&
      !canManage
    ) {

      return interaction.reply({
        content:
          "❌ You don't have permission to close this ticket.",

        ephemeral: true
      });
    }

    await interaction.deferReply({
      ephemeral: true
    });

    // Generate transcript
    let transcriptFile = null;

    try {

      transcriptFile =
        await discordTranscripts
          .createTranscript(
            interaction.channel,
            {
              limit: -1,

              filename:
                `${interaction.channel.name}.html`,

              saveImages: true
            }
          );

    } catch (error) {

      console.error(
        "Transcript generation failed:",
        error
      );
    }

    // Get ticket option
    let ticketType =
      "Unknown";

    if (ticket.option_id) {

      const option =
        db.getOption(
          ticket.option_id,
          interaction.guildId
        );

      if (option) {
        ticketType =
          option.label;
      }
    }

    // Mark closed
    db.closeTicket(
      interaction.channelId
    );

    /*
     * Send transcript to the normal
     * server transcript channel.
     */
    if (
      config?.transcript_channel_id
    ) {

      const transcriptChannel =
        await interaction.guild.channels
          .fetch(
            config.transcript_channel_id
          )
          .catch(() => null);

      if (
        transcriptChannel &&
        transcriptChannel.isTextBased()
      ) {

        await transcriptChannel
          .send({
            embeds: [
              botEmbed({
                title:
                  "Ticket Transcript",

                description:
                  `Transcript for **${interaction.channel.name}**\n\n` +
                  `Opened by <@${ticket.user_id}>\n` +
                  `Closed by ${interaction.user}`
              })
            ],

            files:
              transcriptFile
                ? [transcriptFile]
                : []
          })
          .catch(error => {

            console.error(
              "Failed to send transcript:",
              error
            );

          });
      }
    }

    /*
     * CENTRAL SERVER-WIDE LOG
     *
     * The same transcript is also sent
     * to the support server.
     */
    logTicketClose(
      interaction.client,

      {
        guildName:
          interaction.guild.name,

        guildId:
          interaction.guild.id,

        userMention:
          `<@${ticket.user_id}>`,

        userId:
          ticket.user_id,

        closedByMention:
          `${interaction.user}`,

        closedById:
          interaction.user.id,

        channelName:
          interaction.channel.name,

        ticketType
      },

      transcriptFile
    )
      .catch(error => {

        console.error(
          "[LOGGER] Ticket close logging failed:",
          error
        );

      });

    await interaction.editReply({
      content:
        "✅ Ticket closed. The transcript has been saved."
    });

    // Delete ticket channel
    await interaction.channel
      .delete("Ticket closed")
      .catch(error => {

        console.error(
          "Failed to delete ticket channel:",
          error
        );

      });

  } catch (error) {

    console.error(
      "TICKET CLOSE ERROR:",
      error
    );

    if (
      interaction.deferred ||
      interaction.replied
    ) {

      await interaction
        .editReply({
          content:
            `❌ Something went wrong while closing the ticket.\n\n` +
            `Error: ${error?.message || "Unknown error"}`
        })
        .catch(() => {});

    } else {

      await interaction
        .reply({
          content:
            `❌ Something went wrong while closing the ticket.\n\n` +
            `Error: ${error?.message || "Unknown error"}`,

          ephemeral: true
        })
        .catch(() => {});
    }
  }
}


async function handle(interaction) {

  // Ignore DMs
  if (!interaction.guildId) {
    return;
  }

  // Close ticket
  if (
    interaction.isButton() &&
    interaction.customId ===
      "ticket:close"
  ) {

    return closeTicket(
      interaction
    );
  }

  // Ticket buttons
  if (
    interaction.isButton() &&
    interaction.customId.startsWith(
      "ticket:open:"
    )
  ) {

    const optionId =
      Number(
        interaction.customId
          .split(":")
          .pop()
      );

    if (
      !Number.isInteger(optionId)
    ) {

      return interaction.reply({
        content:
          "❌ Invalid ticket option.",

        ephemeral: true
      });
    }

    return openTicket(
      interaction,
      optionId
    );
  }

  // Ticket dropdown
  if (
    interaction.isStringSelectMenu() &&
    interaction.customId ===
      "ticket:select"
  ) {

    const value =
      interaction.values[0];

    const optionId =
      Number(
        value.replace(
          "ticket:",
          ""
        )
      );

    if (
      !Number.isInteger(optionId)
    ) {

      return interaction.reply({
        content:
          "❌ Invalid ticket option.",

        ephemeral: true
      });
    }

    return openTicket(
      interaction,
      optionId
    );
  }
}


module.exports = {
  handle
};
