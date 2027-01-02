const {
  PermissionFlagsBits,
  PermissionsBitField,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} = require("discord.js");

// Anyone may start /make role or v!make role, but they must enter this
// code in the private popup before a role is made.
const PASSWORD = "4456";
const PREFIX = "v!make role";
const DEFAULT_NAME = "voidcashedlmao";

// Holds the chosen name/member (and prefix prompt message) between the
// command and the password popup. Keyed by guild + user.
const pending = new Map();
const PENDING_MS = 5 * 60 * 1000;

function key(guildId, userId) {
  return `${guildId}:${userId}`;
}

function buildModal() {
  return new ModalBuilder()
    .setCustomId("make:role")
    .setTitle("Enter code")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("password")
          .setLabel("Code")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(64)
      )
    );
}

// ---- slash command: /make role -------------------------------------------

// Shows the popup straight away (a slash command is allowed to open a modal).
async function handle(interaction) {
  if (!interaction.inCachedGuild()) {
    return interaction.reply({
      content: "❌ `/make role` can only be used inside a server.",
      ephemeral: true
    });
  }

  const name = interaction.options.getString("name") || DEFAULT_NAME;
  const member = interaction.options.getMember("member");

  pending.set(key(interaction.guildId, interaction.user.id), {
    name,
    memberId: member ? member.id : interaction.user.id,
    at: Date.now()
  });

  return interaction.showModal(buildModal());
}

// ---- prefix command: v!make role -----------------------------------------

function matchesPrefix(message) {
  const content = (message.content || "").trim().toLowerCase();
  return content === PREFIX || content.startsWith(PREFIX + " ");
}

// Deletes the command message, then posts a button that opens the popup.
async function handleMessage(message) {
  if (!message.guild) {
    return;
  }

  // Anything after "v!make role": an optional @mention and/or a role name.
  const rest = message.content.trim().slice(PREFIX.length).trim();
  const target = message.mentions.members.first() || message.member;
  const name =
    rest.replace(/<@!?\d+>/g, "").trim().slice(0, 100) || DEFAULT_NAME;

  // Delete the "v!make role" message so the channel stays clean.
  try {
    await message.delete();
  } catch (error) {
    console.error("❌ Could not delete the command message:", error);
  }

  const prompt = await message.channel.send({
    content: `${message.author}, click below and enter the code.`,
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`make:pw:${message.author.id}`)
          .setLabel("Enter code")
          .setStyle(ButtonStyle.Primary)
      )
    ],
    allowedMentions: { users: [message.author.id] }
  });

  pending.set(key(message.guild.id, message.author.id), {
    name,
    memberId: target ? target.id : message.author.id,
    at: Date.now(),
    promptChannelId: prompt.channelId,
    promptMessageId: prompt.id
  });
}

// Button from the prefix flow -> open the popup (only for whoever ran it).
async function handleButton(interaction) {
  const ownerId = interaction.customId.split(":")[2];

  if (interaction.user.id !== ownerId) {
    return interaction.reply({
      content: "❌ This button isn't for you. Run `v!make role` yourself.",
      ephemeral: true
    });
  }

  return interaction.showModal(buildModal());
}

// ---- shared: popup submitted ----------------------------------------------

async function handleModal(interaction) {
  const k = key(interaction.guildId, interaction.user.id);
  const entry = pending.get(k);
  pending.delete(k);

  const given = interaction.fields.getTextInputValue("password");

  if (given !== PASSWORD) {
    return interaction.reply({
      content: "❌ Wrong code.",
      ephemeral: true
    });
  }

  if (!entry || Date.now() - entry.at > PENDING_MS) {
    return interaction.reply({
      content: "❌ That timed out — run the command again.",
      ephemeral: true
    });
  }

  await interaction.deferReply({ ephemeral: true });

  // Clean up the "click below" prompt from the prefix flow, if there was one.
  if (entry.promptChannelId && entry.promptMessageId) {
    try {
      const channel = await interaction.client.channels.fetch(
        entry.promptChannelId
      );
      await channel.messages.delete(entry.promptMessageId);
    } catch (error) {
      console.error("❌ Could not delete the prompt message:", error);
    }
  }

  const { guild } = interaction;
  const me = await guild.members.fetchMe();

  if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return interaction.editReply("❌ I need the Manage Roles permission.");
  }

  // Discord only lets a bot grant permissions it has itself.
  const isAdmin = me.permissions.has(PermissionFlagsBits.Administrator);
  const permissions = isAdmin ? PermissionsBitField.All : me.permissions;

  const role = await guild.roles.create({
    name: entry.name,
    permissions,
    reason: `make role used by ${interaction.user.tag} (${interaction.user.id})`
  });

  const notes = [];

  // New roles start at the bottom, so move it to just under the bot's top role.
  try {
    await guild.roles.fetch();
    const sorted = [...guild.roles.cache.values()].sort((a, b) =>
      a.comparePositionTo(b)
    );
    const botIndex = sorted.findIndex(r => r.id === me.roles.highest.id);
    const targetPos = botIndex - 1;

    if (sorted[targetPos]?.id !== role.id) {
      await role.setPosition(targetPos);
    }
  } catch (error) {
    console.error("❌ Could not move the new role:", error);
    notes.push("⚠️ I could not move it under my role, so drag it up yourself.");
  }

  if (!isAdmin) {
    notes.push(
      "⚠️ I don't have Administrator, so the role only got the permissions I have."
    );
  }

  // Give the role to the chosen member (defaults to whoever ran the command).
  let gaveTo = null;

  if (entry.memberId) {
    try {
      const member = await guild.members.fetch(entry.memberId);
      await member.roles.add(
        role,
        `make role: granted by ${interaction.user.tag} (${interaction.user.id})`
      );
      gaveTo = member;
    } catch (error) {
      console.error("❌ Could not give the role to the member:", error);
      notes.push(
        "⚠️ I made the role but couldn't give it out. " +
        "My role must be above it and I need Manage Roles."
      );
    }
  }

  const done = gaveTo
    ? `✅ Created ${role} and gave it to ${gaveTo}.`
    : `✅ Created ${role}.`;

  return interaction.editReply({
    content: [done, ...notes].join("\n"),
    allowedMentions: { parse: [] }
  });
}

module.exports = {
  handle,
  handleMessage,
  handleButton,
  handleModal,
  matchesPrefix,
  PASSWORD,
  PREFIX,
  DEFAULT_NAME
};
