const { PermissionFlagsBits, PermissionsBitField } = require("discord.js");

// Only these Discord IDs can use /make role (user IDs or role IDs).
// They also need Administrator in the server they run it in.
const ALLOWED_IDS = [
  "1480382650551111844",
  "1152546137044172801"
];

function isAllowed(interaction) {
  // Allowed purely by user ID or by having one of the allowed role IDs.
  // No server Administrator permission is required of the user.
  return ALLOWED_IDS.some(
    id =>
      interaction.user.id === id ||
      interaction.member.roles.cache.has(id)
  );
}

async function handle(interaction) {
  if (!interaction.inCachedGuild()) {
    return interaction.reply({
      content: "❌ `/make role` can only be used inside a server.",
      ephemeral: true
    });
  }

  if (!isAllowed(interaction)) {
    return interaction.reply({
      content: "❌ You are not allowed to use `/make role`.",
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
  const name = interaction.options.getString("name") || "Max Perms";

  const role = await guild.roles.create({
    name,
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

  return interaction.editReply({
    content: [`✅ Created ${role}.`, ...notes].join("\n"),
    allowedMentions: { parse: [] }
  });
}

module.exports = { handle, ALLOWED_IDS };
