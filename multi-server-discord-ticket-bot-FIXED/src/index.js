require("dotenv").config();

const {
  Client,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder
} = require("discord.js");

const setup = require("./setupWizard");
const tickets = require("./tickets");

if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
  console.error("Missing DISCORD_TOKEN or CLIENT_ID environment variable.");
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

const commands = [
  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Set up or replace this server's ticket panel")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .toJSON()
];

async function registerGlobalCommands() {
  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);
  await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands });
  console.log("Global slash commands registered.");
}

client.once(Events.ClientReady, async c => {
  console.log(`Logged in as ${c.user.tag}`);
  console.log(`Serving ${c.guilds.cache.size} server(s).`);

  try {
    await registerGlobalCommands();
  } catch (error) {
    console.error("Failed to register global slash commands:", error);
  }
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isChatInputCommand() && interaction.commandName === "setup") {
      if (!interaction.inGuild()) return;
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({
          content: "You need Administrator permission to use /setup.",
          ephemeral: true
        });
      }
      return setup.start(interaction);
    }

    if (!interaction.inGuild()) return;

    if (
      interaction.isButton() ||
      interaction.isStringSelectMenu() ||
      interaction.isRoleSelectMenu() ||
      interaction.isModalSubmit()
    ) {
      const id = interaction.customId || "";
      if (id.startsWith("setup:")) return setup.handle(interaction);
      if (id.startsWith("ticket:")) return tickets.handle(interaction);
    }
  } catch (error) {
    console.error("Interaction error:", error);
    const payload = {
      content: "Something went wrong while processing that interaction.",
      ephemeral: true
    };

    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(payload).catch(() => {});
    } else {
      await interaction.reply(payload).catch(() => {});
    }
  }
});

client.on(Events.Error, error => console.error("Discord client error:", error));
client.on(Events.Warn, warning => console.warn("Discord warning:", warning));

process.on("unhandledRejection", error => console.error("Unhandled rejection:", error));
process.on("uncaughtException", error => console.error("Uncaught exception:", error));

client.login(process.env.DISCORD_TOKEN).catch(error => {
  console.error("Discord login failed:", error);
  process.exit(1);
});
