require("dotenv").config();

const {
  Client,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits
} = require("discord.js");

const setup = require("./setupWizard");
const tickets = require("./tickets");
const applications = require("./applications");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.MessageContent
  ]
});

client.once(Events.ClientReady, c => {
  console.log(`Logged in as ${c.user.tag}`);
  console.log(`Serving ${c.guilds.cache.size} server(s).`);

  c.user.setActivity(
    `/help | glazebot.netlify.app`,
    {
      type: 3
    }
  );
});

client.on(Events.InteractionCreate, async interaction => {
  try {

    /*
     * =========================
     * APPLICATIONS
     * =========================
     */

    if (
      interaction.isChatInputCommand() &&
      interaction.commandName === "app"
    ) {
      return applications.handle(interaction);
    }

    if (
      interaction.customId &&
      (
        interaction.customId.startsWith("appsetup:") ||
        interaction.customId.startsWith("application:") ||
        interaction.customId.startsWith("appdm:") ||
        interaction.customId.startsWith("app:")
      )
    ) {
      return applications.handle(interaction);
    }

    /*
     * =========================
     * TICKETS
     * =========================
     */

    if (
      interaction.isChatInputCommand() &&
      interaction.commandName === "setup"
    ) {
      if (
        !interaction.memberPermissions?.has(
          PermissionFlagsBits.Administrator
        )
      ) {
        return interaction.reply({
          content:
            "❌ You need Administrator permission to use /setup.",
          ephemeral: true
        });
      }

      return setup.start(interaction);
    }

    /*
     * =========================
     * SETUP WIZARD
     * =========================
     */

    if (
      interaction.isButton() ||
      interaction.isStringSelectMenu() ||
      interaction.isRoleSelectMenu() ||
      interaction.isChannelSelectMenu() ||
      interaction.isModalSubmit()
    ) {
      const id = interaction.customId || "";

      if (id.startsWith("setup:")) {
        return setup.handle(interaction);
      }

      if (id.startsWith("ticket:")) {
        return tickets.handle(interaction);
      }
    }

  } catch (error) {

    console.error(
      "Interaction error:",
      error
    );

    const payload = {
      content:
        "❌ Something went wrong while processing that interaction.",
      ephemeral: true
    };

    if (
      interaction.replied ||
      interaction.deferred
    ) {
      await interaction
        .followUp(payload)
        .catch(() => {});
    } else {
      await interaction
        .reply(payload)
        .catch(() => {});
    }
  }
});


/*
 * =========================
 * DM MESSAGES
 * =========================
 */

client.on(Events.MessageCreate, async message => {
  try {
    if (message.author.bot) return;

    if (!message.guild) {
      return applications.handleDmMessage(message);
    }
  } catch (error) {
    console.error(
      "DM message error:",
      error
    );
  }
});


/*
 * =========================
 * DISCORD ERRORS
 * =========================
 */

client.on(
  Events.Error,
  console.error
);


/*
 * =========================
 * START BOT
 * =========================
 */

if (!process.env.DISCORD_TOKEN) {
  console.error(
    "Missing DISCORD_TOKEN in .env"
  );

  process.exit(1);
}

client.login(
  process.env.DISCORD_TOKEN
);
