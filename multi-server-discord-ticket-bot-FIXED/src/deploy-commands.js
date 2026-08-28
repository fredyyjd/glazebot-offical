require("dotenv").config();

const {
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits
} = require("discord.js");

if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
  console.error("DISCORD_TOKEN and CLIENT_ID are required.");
  process.exit(1);
}

const commands = [
  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Set up or replace this server's ticket panel")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("embed")
    .setDescription("Send a custom embed or plain text message")
    .addStringOption(option =>
      option
        .setName("message")
        .setDescription("The message to send")
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName("title")
        .setDescription("Optional embed title")
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName("plain_text")
        .setDescription("Send as normal text instead of an embed")
        .setRequired(false)
    )
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageMessages
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("app")
    .setDescription("Application commands")
    .addSubcommand(subcommand =>
      subcommand
        .setName("setup")
        .setDescription("Create an application")
    )
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .toJSON()
];

const rest = new REST({
  version: "10"
}).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log("Deploying global slash commands...");

    await rest.put(
      Routes.applicationCommands(
        process.env.CLIENT_ID
      ),
      {
        body: commands
      }
    );

    console.log(
      "Global commands deployed:"
    );

    console.log("/setup");
    console.log("/embed");
    console.log("/app setup");
  } catch (error) {
    console.error(
      "Failed to deploy commands:",
      error
    );

    process.exit(1);
  }
})();
