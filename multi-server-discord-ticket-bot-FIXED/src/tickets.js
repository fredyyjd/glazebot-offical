const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
  StringSelectMenuBuilder
} = require("discord.js");
const discordTranscripts = require("discord-html-transcripts");
const db = require("./db");
const { botEmbed, makeTicketButton } = require("./utils");

async function openTicket(interaction, optionId) {
  const config = db.getConfig(interaction.guildId);
  const option = db.getOption(optionId, interaction.guildId);

  if (!config || !option) {
    return interaction.reply({ content: "This ticket panel is not configured correctly.", ephemeral: true });
  }

  const current = db.countOpen(interaction.guildId, interaction.user.id);
  if (current >= config.max_open_tickets) {
    return interaction.reply({
      content: `You already have the maximum of **${config.max_open_tickets}** open ticket(s).`,
      ephemeral: true
    });
  }

  await interaction.deferReply({ ephemeral: true });

  const safeName = interaction.user.username.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 20) || "user";
  const channelName = `ticket-${safeName}-${Date.now().toString().slice(-5)}`;

  const overwrites = [
    {
      id: interaction.guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel]
    },
    {
      id: interaction.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles
      ]
    }
  ];

  if (config.transcript_role_id) {
    overwrites.push({
      id: config.transcript_role_id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory
      ]
    });
  }

  overwrites.push({
    id: interaction.client.user.id,
    allow: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.ReadMessageHistory,
      PermissionFlagsBits.ManageChannels,
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.AttachFiles
    ]
  });

  const channel = await interaction.guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: option.category_id || undefined,
    permissionOverwrites: overwrites,
    topic: `Ticket for ${interaction.user.tag} | Type: ${option.label}`
  });

  db.insertTicket(channel.id, interaction.guildId, interaction.user.id, option.id);

  const ticketEmbed = botEmbed({
    title: `${option.emoji || "🎫"} ${option.label}`,
    description:
      `Welcome ${interaction.user}!\n\n` +
      `A member of the support team will help you shortly.\n` +
      `When you're finished, use the **Close Ticket** button below.`
  });

  await channel.send({
    content: `${interaction.user}${config.transcript_role_id ? ` <@&${config.transcript_role_id}>` : ""}`,
    embeds: [ticketEmbed],
    components: [new ActionRowBuilder().addComponents(makeTicketButton())]
  });

  await interaction.editReply({ content: `Your ticket has been created: ${channel}` });
}

async function closeTicket(interaction) {
  const ticket = db.getTicket(interaction.channelId);
  if (!ticket || ticket.status !== "open") {
    return interaction.reply({ content: "This channel is not an open ticket.", ephemeral: true });
  }

  const config = db.getConfig(interaction.guildId);
  const isOwner = ticket.user_id === interaction.user.id;
  const isStaff = config?.transcript_role_id && interaction.member.roles.cache.has(config.transcript_role_id);

  if (!isOwner && !isStaff && !interaction.member.permissions.has(PermissionFlagsBits.ManageChannels)) {
    return interaction.reply({ content: "You don't have permission to close this ticket.", ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });

  let transcriptFile = null;
  try {
    transcriptFile = await discordTranscripts.createTranscript(interaction.channel, {
      limit: -1,
      filename: `${interaction.channel.name}.html`,
      saveImages: true
    });
  } catch (error) {
    console.error("Transcript generation failed:", error);
  }

  db.closeTicket(interaction.channelId);

  if (config?.transcript_channel_id) {
    const transcriptChannel = interaction.guild.channels.cache.get(config.transcript_channel_id);
    if (transcriptChannel?.isTextBased()) {
      await transcriptChannel.send({
        embeds: [botEmbed({
          title: "Ticket Transcript",
          description: `Transcript for **${interaction.channel.name}**
Opened by <@${ticket.user_id}>
Closed by ${interaction.user}`
        })],
        files: transcriptFile ? [transcriptFile] : []
      }).catch(console.error);
    }
  }

  await interaction.editReply({ content: "Ticket closed. The transcript has been saved." });
  await interaction.channel.delete("Ticket closed").catch(console.error);
}

async function handle(interaction) {
  if (!interaction.guildId) return;

  if (interaction.isButton() && interaction.customId === "ticket:close") {
    return closeTicket(interaction);
  }

  if (interaction.isButton() && interaction.customId.startsWith("ticket:open:")) {
    const optionId = Number(interaction.customId.split(":").pop());
    return openTicket(interaction, optionId);
  }

  if (interaction.isStringSelectMenu() && interaction.customId === "ticket:select") {
    const value = interaction.values[0];
    const optionId = Number(value.replace("ticket:", ""));
    return openTicket(interaction, optionId);
  }
}

module.exports = { handle };
