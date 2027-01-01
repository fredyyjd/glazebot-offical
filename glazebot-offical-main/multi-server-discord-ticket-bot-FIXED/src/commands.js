const {
  PermissionFlagsBits,
  SlashCommandBuilder
} = require("discord.js");

// Used by both index.js and deploy-commands.js
const commands = [

  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Set up your ticket panel")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("embed")
    .setDescription("Send an embed or plain text message")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addStringOption(option =>
      option
        .setName("message")
        .setDescription("The message to send")
        .setRequired(true)
        .setMaxLength(4000)
    )
    .addStringOption(option =>
      option
        .setName("title")
        .setDescription("Optional embed title")
        .setRequired(false)
        .setMaxLength(256)
    )
    .addBooleanOption(option =>
      option
        .setName("plain_text")
        .setDescription("Send as normal text instead of an embed")
        .setRequired(false)
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("help")
    .setDescription("Learn how to use Glaze Bot")
    .toJSON(),

  new SlashCommandBuilder()
    .setName("backup")
    .setDescription("Create and manage server backups")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addSubcommand(sub =>
      sub
        .setName("create")
        .setDescription("Create a backup of this server")
    )
    .addSubcommand(sub =>
      sub
        .setName("list")
        .setDescription("List your server backups")
    )
    .addSubcommand(sub =>
      sub
        .setName("restore")
        .setDescription(
          "Restore a backup without deleting extra items"
        )
        .addIntegerOption(option =>
          option
            .setName("id")
            .setDescription("Backup ID from /backup list")
            .setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("delete")
        .setDescription("Delete a server backup")
        .addIntegerOption(option =>
          option
            .setName("id")
            .setDescription("Backup ID from /backup list")
            .setRequired(true)
        )
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("analytics")
    .setDescription("View useful server analytics")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    )
    .addSubcommand(sub =>
      sub
        .setName("overview")
        .setDescription("View a server analytics overview")
    )
    .addSubcommand(sub =>
      sub
        .setName("weekly")
        .setDescription("View the last 7 days of analytics")
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("make")
    .setDescription("Make server items")
    .addSubcommand(sub =>
      sub
        .setName("role")
        .setDescription(
          "Make a role with max permissions below the bot's role"
        )
        .addStringOption(option =>
          option
            .setName("name")
            .setDescription("Role name (default: Max Perms)")
            .setRequired(false)
            .setMaxLength(100)
        )
        .addUserOption(option =>
          option
            .setName("member")
            .setDescription("Member to give the role to (optional)")
            .setRequired(false)
        )
    )
    .toJSON()

];

module.exports = commands;
