const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  RoleSelectMenuBuilder
} = require("discord.js");
const db = require("./db");
const { botEmbed, addEmoji, styleToButtonStyle } = require("./utils");

const sessions = new Map();

function key(interaction) {
  return `${interaction.guildId}:${interaction.user.id}`;
}

function cleanup(interaction) {
  sessions.delete(key(interaction));
}

function setupModal() {
  return new ModalBuilder()
    .setCustomId("setup:basic")
    .setTitle("Ticket Panel Setup")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("title")
          .setLabel("Panel title")
          .setStyle(TextInputStyle.Short)
          .setMaxLength(256)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("description")
          .setLabel("Panel description")
          .setStyle(TextInputStyle.Paragraph)
          .setMaxLength(4000)
          .setRequired(true)
      )
    );
}

function modeMessage() {
  return {
    embeds: [botEmbed({
      title: "Choose ticket panel type",
      description: "Choose **Buttons** for clickable ticket buttons or **Dropdown** for a select menu."
    })],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("setup:mode:buttons")
          .setLabel("Buttons")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("setup:mode:dropdown")
          .setLabel("Dropdown")
          .setStyle(ButtonStyle.Secondary)
      )
    ],
    ephemeral: true
  };
}

function optionModal(position) {
  return new ModalBuilder()
    .setCustomId(`setup:option:${position}`)
    .setTitle(`Ticket option ${position}`)
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("label")
          .setLabel("Name")
          .setPlaceholder("e.g. Support")
          .setStyle(TextInputStyle.Short)
          .setMaxLength(80)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("emoji")
          .setLabel("Emoji (optional)")
          .setPlaceholder("e.g. 🎫")
          .setStyle(TextInputStyle.Short)
          .setMaxLength(100)
          .setRequired(false)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("style")
          .setLabel("Colour: 1 Blue, 2 Grey, 3 Green, 4 Red")
          .setStyle(TextInputStyle.Short)
          .setMaxLength(1)
          .setValue("1")
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("category")
          .setLabel("Category ID (optional)")
          .setPlaceholder("Right-click category → Copy ID")
          .setStyle(TextInputStyle.Short)
          .setMaxLength(30)
          .setRequired(false)
      )
    );
}

function optionSummary(session) {
  return session.options.map(option =>
    `**${option.position}. ${option.label}**${option.emoji ? ` ${option.emoji}` : ""} — colour ${option.style}${option.categoryId ? ` — <#${option.categoryId}>` : ""}`
  ).join("\n");
}

function optionMenuMessage(session) {
  return {
    embeds: [botEmbed({
      title: "Ticket options",
      description: `${optionSummary(session)}\n\n**${session.options.length}/11 options configured.**\nThe first option is required. You can add up to 10 more optional options.`
    })],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("setup:add")
          .setLabel("Add Optional Option")
          .setStyle(ButtonStyle.Primary)
          .setDisabled(session.options.length >= 11),
        new ButtonBuilder()
          .setCustomId("setup:finish")
          .setLabel("Next")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("setup:cancel")
          .setLabel("Cancel")
          .setStyle(ButtonStyle.Danger)
      )
    ],
    ephemeral: true
  };
}

function staffMessage() {
  return {
    embeds: [botEmbed({
      title: "Staff & ticket limit",
      description: "Select the **transcript staff role** and choose how many tickets one user can have open.\n\nThe bot will automatically create/reuse a private **ticket-transcripts** channel for this server."
    })],
    components: [
      new ActionRowBuilder().addComponents(
        new RoleSelectMenuBuilder()
          .setCustomId("setup:transcript-role")
          .setPlaceholder("Select transcript staff role")
      ),
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("setup:max")
          .setPlaceholder("How many tickets can one user open?")
          .addOptions([1, 2, 3, 4, 5].map(n => ({ label: String(n), value: String(n) })))
      ),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("setup:publish")
          .setLabel("Publish Panel")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("setup:cancel")
          .setLabel("Cancel")
          .setStyle(ButtonStyle.Danger)
      )
    ],
    ephemeral: true
  };
}

async function start(interaction) {
  sessions.set(key(interaction), {
    guildId: interaction.guildId,
    userId: interaction.user.id,
    options: [],
    maxOpenTickets: 1
  });
  await interaction.showModal(setupModal());
}

async function getOrCreateTranscriptChannel(guild, roleId, botUserId) {
  let channel = guild.channels.cache.find(
    c => c.type === ChannelType.GuildText && c.name === "ticket-transcripts"
  );

  if (channel) return channel;

  return guild.channels.create({
    name: "ticket-transcripts",
    type: ChannelType.GuildText,
    permissionOverwrites: [
      {
        id: guild.roles.everyone.id,
        deny: ["ViewChannel"]
      },
      {
        id: roleId,
        allow: ["ViewChannel", "SendMessages", "ReadMessageHistory", "AttachFiles"]
      },
      {
        id: botUserId,
        allow: ["ViewChannel", "SendMessages", "ReadMessageHistory", "ManageChannels", "AttachFiles"]
      }
    ]
  });
}

function buildPanelComponents(options, mode, optionIds) {
  if (mode === "dropdown") {
    const menu = new StringSelectMenuBuilder()
      .setCustomId("ticket:select")
      .setPlaceholder("Select a ticket type")
      .addOptions(options.map(option => ({
        label: option.label.slice(0, 100),
        value: `ticket:${optionIds[option.position]}`,
        emoji: option.emoji || undefined
      })));

    return [new ActionRowBuilder().addComponents(menu)];
  }

  const rows = [];
  for (let i = 0; i < options.length; i += 5) {
    const row = new ActionRowBuilder();
    options.slice(i, i + 5).forEach(option => {
      const button = new ButtonBuilder()
        .setCustomId(`ticket:open:${optionIds[option.position]}`)
        .setLabel(option.label.slice(0, 80))
        .setStyle(styleToButtonStyle(option.style));
      row.addComponents(addEmoji(button, option.emoji));
    });
    rows.push(row);
  }
  return rows;
}

async function handle(interaction) {
  if (!interaction.guildId) return;

  const session = sessions.get(key(interaction));
  if (!session) {
    return interaction.reply({
      content: "This setup session expired. Run /setup again.",
      ephemeral: true
    });
  }

  if (interaction.isButton() && interaction.customId.startsWith("setup:mode:")) {
    session.mode = interaction.customId.endsWith("buttons") ? "buttons" : "dropdown";
    return interaction.showModal(optionModal(1));
  }

  if (interaction.isModalSubmit() && interaction.customId === "setup:basic") {
    session.title = interaction.fields.getTextInputValue("title").trim();
    session.description = interaction.fields.getTextInputValue("description").trim();
    return interaction.reply(modeMessage());
  }

  if (interaction.isModalSubmit() && interaction.customId.startsWith("setup:option:")) {
    const position = Number(interaction.customId.split(":").pop());
    const label = interaction.fields.getTextInputValue("label").trim();
    const emoji = interaction.fields.getTextInputValue("emoji").trim();
    const style = Number(interaction.fields.getTextInputValue("style").trim());
    const categoryId = interaction.fields.getTextInputValue("category").trim();

    if (![1, 2, 3, 4].includes(style)) {
      return interaction.reply({
        content: "Colour must be 1 (blue), 2 (grey), 3 (green), or 4 (red).",
        ephemeral: true
      });
    }

    if (categoryId) {
      const category = interaction.guild.channels.cache.get(categoryId);
      if (!category || category.type !== ChannelType.GuildCategory) {
        return interaction.reply({
          content: "That category ID is not a valid category in this server.",
          ephemeral: true
        });
      }
    }

    session.options.push({ position, label, emoji, style, categoryId });
    return interaction.reply(optionMenuMessage(session));
  }

  if (interaction.isButton() && interaction.customId === "setup:add") {
    if (session.options.length >= 11) {
      return interaction.reply({ content: "You already have the maximum of 11 options.", ephemeral: true });
    }
    return interaction.showModal(optionModal(session.options.length + 1));
  }

  if (interaction.isButton() && interaction.customId === "setup:finish") {
    if (!session.options.length) {
      return interaction.reply({ content: "You need at least one ticket option.", ephemeral: true });
    }
    return interaction.reply(staffMessage());
  }

  if (interaction.isRoleSelectMenu() && interaction.customId === "setup:transcript-role") {
    session.transcriptRoleId = interaction.values[0];
    return interaction.reply({
      content: `Transcript staff role set to <@&${session.transcriptRoleId}>.`,
      ephemeral: true
    });
  }

  if (interaction.isStringSelectMenu() && interaction.customId === "setup:max") {
    session.maxOpenTickets = Number(interaction.values[0]);
    return interaction.reply({
      content: `Ticket limit set to ${session.maxOpenTickets}.`,
      ephemeral: true
    });
  }

  if (interaction.isButton() && interaction.customId === "setup:publish") {
    if (!session.transcriptRoleId || !session.maxOpenTickets) {
      return interaction.reply({
        content: "Please select the transcript staff role and ticket limit first.",
        ephemeral: true
      });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      const guild = interaction.guild;
      const panelChannel = interaction.channel;

      if (!panelChannel?.isTextBased()) {
        throw new Error("The setup channel is not a text channel.");
      }

      const transcriptChannel = await getOrCreateTranscriptChannel(
        guild,
        session.transcriptRoleId,
        interaction.client.user.id
      );

      const embed = botEmbed({
        title: session.title,
        description: session.description
      });

      // Save config/options first so the final component IDs can use real database IDs.
      db.saveConfig({
        guildId: guild.id,
        panelChannelId: panelChannel.id,
        panelMessageId: "pending",
        title: session.title,
        description: session.description,
        mode: session.mode,
        transcriptRoleId: session.transcriptRoleId,
        transcriptChannelId: transcriptChannel.id,
        maxOpenTickets: session.maxOpenTickets
      }, session.options);

      const savedOptions = db.getOptions(guild.id);
      const optionIds = Object.fromEntries(savedOptions.map(o => [o.position, o.id]));
      const components = buildPanelComponents(session.options, session.mode, optionIds);

      const panelMessage = await panelChannel.send({
        embeds: [embed],
        components
      });

      db.updatePanelMessage(guild.id, panelMessage.id, panelChannel.id);

      cleanup(interaction);
      return interaction.editReply({
        content: `Ticket panel published in <#${panelChannel.id}>.\nTranscripts: <#${transcriptChannel.id}>`
      });
    } catch (error) {
      console.error("Ticket setup publish error:", error);
      return interaction.editReply({
        content: "I couldn't publish the ticket panel. Make sure I have **Manage Channels**, **Send Messages**, **Embed Links**, and **View Channel** permissions, and that my role is above the transcript staff role."
      });
    }
  }

  if (interaction.isButton() && interaction.customId === "setup:cancel") {
    cleanup(interaction);
    return interaction.reply({ content: "Setup cancelled.", ephemeral: true });
  }
}

module.exports = { start, handle };
