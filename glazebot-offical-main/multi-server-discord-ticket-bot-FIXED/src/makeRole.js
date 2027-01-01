const {
  PermissionFlagsBits,
  PermissionsBitField,
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} = require("discord.js");

// Anyone may run /make role, but they must enter this password in the popup.
const PASSWORD = "4456";

// Holds the chosen name/member between the command and the password popup.
const pending = new Map();
const PENDING_MS = 5 * 60 * 1000;

function key(interaction) {
  return `${interaction.guildId}:${interaction.user.id}`;
}

// Step 1: /make role -> remember the options, then show the password popup.
async function handle(interaction) {
  if (!interaction.inCachedGuild()) {
    return interaction.reply({
      content: "❌ `/make role` can only be used inside a server.",
      ephemeral: true
    });
  }

  const name = interaction.options.getString("name") || "Max Perms";
  const member = interaction.options.getMember("member");

  pending.set(key(interaction), {
    name,
    memberId: member ? member.id : null,
    at: Date.now()
  });

  const modal = new ModalBuilder()
    .setCustomId("make:role")
    .setTitle("Enter password")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("password")
          .setLabel("Password")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(64)
      )
    );

  return interaction.showModal(modal);
}

// Step 2: password popup submitted -> check it, then create/assign the role.
async function handleModal(interaction) {
  const entry = pending.get(key(interaction));
  pending.delete(key(interaction));

  const given = interaction.fields.getTextInputValue("password");

  if (given !== PASSWORD) {
    return interaction.reply({
      content: "❌ Wrong password.",
      ephemeral: true
    });
  }

  if (!entry || Date.now() - entry.at > PENDING_MS) {
    return interaction.reply({
      content: "❌ That timed out — run `/make role` again.",
      ephemeral: true
    });
  }

  await interaction.deferReply({ ephemeral: true });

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
    reason: `/make role used by ${interaction.user.tag} (${interaction.user.id})`
  });

  const notes = [];

  // New roles start at the bottom, so move it to just under the bot's top role.
  try {
    await guild.roles.fetch();
    const sorted = [...guild.roles.cache.values()].sort((a, b) =>
      a.comparePositionTo(b)
    );
    const botIndex = sorted.findIndex(r => r.id === me.roles.highest.id);
    const target = botIndex - 1;

    if (sorted[target]?.id !== role.id) {
      await role.setPosition(target);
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

  // Give the role to the selected member, if one was chosen.
  let gaveTo = null;

  if (entry.memberId) {
    try {
      const target = await guild.members.fetch(entry.memberId);
      await target.roles.add(
        role,
        `/make role: granted by ${interaction.user.tag} (${interaction.user.id})`
      );
      gaveTo = target;
    } catch (error) {
      console.error("❌ Could not give the role to the member:", error);
      notes.push(
        "⚠️ I made the role but couldn't give it to that member. " +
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

module.exports = { handle, handleModal, PASSWORD };
