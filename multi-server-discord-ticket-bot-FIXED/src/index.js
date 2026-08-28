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
const embed = require("./embed");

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
    "/help | glazebot.netlify.app",
    {
      type: 3
    }
  );
});

client.on(
  Events.InteractionCreate,
  async interaction => {
    try {

      // =========================
      // EMBED
      // =========================

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "embed"
      ) {
        if (
          !interaction.memberPermissions?.has(
            PermissionFlagsBits.ManageMessages
          )
        ) {
          return interaction.reply({
            content:
              "❌ You need Manage Messages permission to use /embed.",
            ephemeral: true
          });
        }

        return embed.handle(interaction);
      }


      // =========================
      // APPLICATION COMMAND
      // =========================

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "app"
      ) {
        return applications.handle(interaction);
      }


      // =========================
      // TICKET SETUP
      // =========================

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


      // =========================
      // APPLICATION BUTTONS / MENUS
      // =========================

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


      // =========================
      // TICKET BUTTONS / MENUS
      // =========================

      if (
        interaction.isButton() ||
        interaction.isStringSelectMenu() ||
        interaction.isRoleSelectMenu() ||
        interaction.isChannelSelectMenu() ||
        interaction.isModalSubmit()
      ) {
        const id =
          interaction.customId || "";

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
  }
);


// =========================
// DM APPLICATION ANSWERS
// =========================

client.on(
  Events.MessageCreate,
  async message => {
    try {
      if (message.author.bot) {
        return;
      }

      if (!message.guild) {
        return applications.handleDmMessage(
          message
        );
      }
    } catch (error) {
      console.error(
        "DM message error:",
        error
      );
    }
  }
);


client.on(
  Events.Error,
  console.error
);


// =========================
// LOGIN
// =========================

if (!process.env.DISCORD_TOKEN) {
  console.error(
    "Missing DISCORD_TOKEN in .env"
  );

  process.exit(1);
}

client.login(
  process.env.DISCORD_TOKEN
);
