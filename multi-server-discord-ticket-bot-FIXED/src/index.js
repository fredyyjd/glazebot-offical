require("dotenv").config();

const {
  Client,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
  ActivityType,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  EmbedBuilder,
  REST,
  Routes,
  SlashCommandBuilder
} = require("discord.js");

const setup = require("./setupWizard");
const tickets = require("./tickets");
const applications = require("./applications");
const embed = require("./embed");
const { botEmbed } = require("./utils");

/* =========================================================
   ENVIRONMENT
========================================================= */

if (
  !process.env.DISCORD_TOKEN ||
  !process.env.CLIENT_ID
) {
  console.error(
    "❌ DISCORD_TOKEN and CLIENT_ID are required."
  );

  process.exit(1);
}

/* =========================================================
   CLIENT
========================================================= */

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages
  ]
});

/* =========================================================
   SLASH COMMANDS
========================================================= */

const commands = [

  /* /setup */

  new SlashCommandBuilder()
    .setName("setup")
    .setDescription(
      "Set up your ticket panel"
    )
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .toJSON(),

  /* /embed */

  new SlashCommandBuilder()
    .setName("embed")
    .setDescription(
      "Send an embed or plain text message"
    )
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addStringOption(option =>
      option
        .setName("message")
        .setDescription(
          "The message to send"
        )
        .setRequired(true)
        .setMaxLength(4000)
    )
    .addStringOption(option =>
      option
        .setName("title")
        .setDescription(
          "Optional embed title"
        )
        .setRequired(false)
        .setMaxLength(256)
    )
    .addBooleanOption(option =>
      option
        .setName("plain_text")
        .setDescription(
          "Send as normal text instead of an embed"
        )
        .setRequired(false)
    )
    .toJSON(),

  /* /help */

  new SlashCommandBuilder()
    .setName("help")
    .setDescription(
      "Learn how to use Glaze Bot"
    )
    .toJSON(),

  /* /app setup */

  new SlashCommandBuilder()
    .setName("app")
    .setDescription(
      "Application commands"
    )
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName("setup")
        .setDescription(
          "Set up an application"
        )
    )
    .toJSON()
];

/* =========================================================
   BOT STATUS
========================================================= */

function updateBotStatus() {
  if (!client.user) {
    return;
  }

  const serverCount =
    client.guilds.cache.size;

  client.user.setPresence({
    status: "online",

    activities: [
      {
        name:
          "/help | glazebot.netlify.app",

        type:
          ActivityType.Watching
      }
    ]
  });

  console.log(
    `👀 Watching ${serverCount} server(s).`
  );
}

/* =========================================================
   REGISTER COMMANDS
========================================================= */

async function registerCommands() {
  try {
    const rest =
      new REST({
        version: "10"
      }).setToken(
        process.env.DISCORD_TOKEN
      );

    await rest.put(
      Routes.applicationCommands(
        process.env.CLIENT_ID
      ),
      {
        body: commands
      }
    );

    console.log(
      "✅ Global /setup /embed /help /app commands registered."
    );

  } catch (error) {
    console.error(
      "❌ Failed to register slash commands:",
      error
    );
  }
}

/* =========================================================
   READY
========================================================= */

client.once(
  Events.ClientReady,
  async readyClient => {

    console.log(
      `✅ Logged in as ${readyClient.user.tag}`
    );

    console.log(
      `🌐 In ${client.guilds.cache.size} server(s).`
    );

    updateBotStatus();

    await registerCommands();
  }
);

/* =========================================================
   SERVER JOIN
========================================================= */

client.on(
  Events.GuildCreate,
  guild => {

    console.log(
      `➕ Joined ${guild.name} (${guild.id})`
    );

    updateBotStatus();
  }
);

/* =========================================================
   SERVER LEAVE
========================================================= */

client.on(
  Events.GuildDelete,
  guild => {

    console.log(
      `➖ Left ${guild.name} (${guild.id})`
    );

    updateBotStatus();
  }
);

/* =========================================================
   INTERACTIONS
========================================================= */

client.on(
  Events.InteractionCreate,
  async interaction => {

    try {

      /* =====================================================
         /HELP
      ===================================================== */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "help"
      ) {

        const helpEmbed =
          new EmbedBuilder()
            .setTitle(
              "📚 Glaze Bot Help"
            )
            .setDescription(
              "Select a feature below to see a quick step-by-step guide."
            )
            .setFooter({
              text:
                "Glaze Bot"
            });

        const menu =
          new StringSelectMenuBuilder()
            .setCustomId(
              "help:menu"
            )
            .setPlaceholder(
              "Select a feature..."
            )
            .addOptions(

              {
                label:
                  "Ticket Setup",

                description:
                  "How to create your ticket panel.",

                value:
                  "setup",

                emoji:
                  "🎫"
              },

              {
                label:
                  "Embeds",

                description:
                  "How to send embeds or plain text.",

                value:
                  "embed",

                emoji:
                  "📢"
              },

              {
                label:
                  "Applications",

                description:
                  "How to create and use applications.",

                value:
                  "applications",

                emoji:
                  "📝"
              }
            );

        const row =
          new ActionRowBuilder()
            .addComponents(menu);

        return interaction.reply({
          embeds: [helpEmbed],

          components: [row],

          ephemeral: true
        });
      }

      /* =====================================================
         HELP MENU
      ===================================================== */

      if (
        interaction.isStringSelectMenu() &&
        interaction.customId ===
          "help:menu"
      ) {

        const selected =
          interaction.values[0];

        /* ===================================================
           TICKETS
        =================================================== */

        if (
          selected === "setup"
        ) {

          const help =
            new EmbedBuilder()
              .setTitle(
                "🎫 Ticket Setup"
              )
              .setDescription(
                "**1.** Use `/setup`.\n" +
                "**2.** Enter your panel details.\n" +
                "**3.** Choose Buttons or Dropdown.\n" +
                "**4.** Add your ticket options.\n" +
                "**5.** Choose categories if needed.\n" +
                "**6.** Choose staff/transcript settings.\n" +
                "**7.** Publish the panel.\n\n" +
                "🎉 Your ticket system is ready!"
              )
              .setFooter({
                text:
                  "Glaze Bot"
              });

          return interaction.update({
            embeds: [help],
            components: []
          });
        }

        /* ===================================================
           EMBEDS
        =================================================== */

        if (
          selected === "embed"
        ) {

          const help =
            new EmbedBuilder()
              .setTitle(
                "📢 Embeds"
              )
              .setDescription(
                "**1.** Use `/embed`.\n" +
                "**2.** Enter your `message`.\n" +
                "**3.** Add a `title` if you want one.\n" +
                "**4.** Set `plain_text` to **True** for a normal message.\n\n" +

                "**Embed:**\n" +
                "`/embed message: Welcome! title: Welcome`\n\n" +

                "**Plain text:**\n" +
                "`/embed message: Welcome! plain_text: True`"
              )
              .setFooter({
                text:
                  "Glaze Bot"
              });

          return interaction.update({
            embeds: [help],
            components: []
          });
        }

        /* ===================================================
           APPLICATIONS
        =================================================== */

        if (
          selected ===
          "applications"
        ) {

          const help =
            new EmbedBuilder()
              .setTitle(
                "📝 Applications"
              )
              .setDescription(
                "**1.** Use `/app setup`.\n" +
                "**2.** Enter the title, description and number of questions.\n" +
                "**3.** Create each question.\n" +
                "**4.** Choose **Sentence Answer** or **Selection**.\n" +
                "**5.** For Selection, enter options like `Yes, No, Maybe`.\n" +
                "**6.** Choose the channel for completed applications.\n" +
                "**7.** The bot posts an **Apply** button.\n" +
                "**8.** Applicants answer the questions in DMs.\n" +
                "**9.** Written answers use an **Answer** button and popup.\n" +
                "**10.** Completed applications appear in your chosen channel with **Accept** and **Deny**.\n\n" +
                "🎉 That's it!"
              )
              .setFooter({
                text:
                  "Glaze Bot"
              });

          return interaction.update({
            embeds: [help],
            components: []
          });
        }
      }

      /* =====================================================
         /SETUP
      ===================================================== */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName ===
          "setup"
      ) {

        if (
          !interaction.inGuild()
        ) {
          return interaction.reply({
            content:
              "❌ `/setup` can only be used inside a server.",
            ephemeral: true
          });
        }

        if (
          !interaction.memberPermissions?.has(
            PermissionFlagsBits.Administrator
          )
        ) {
          return interaction.reply({
            content:
              "❌ You need Administrator permission to use `/setup`.",
            ephemeral: true
          });
        }

        return setup.start(
          interaction
        );
      }

      /* =====================================================
         /EMBED
      ===================================================== */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName ===
          "embed"
      ) {

        if (
          !interaction.inGuild()
        ) {
          return interaction.reply({
            content:
              "❌ `/embed` can only be used inside a server.",
            ephemeral: true
          });
        }

        if (
          !interaction.memberPermissions?.has(
            PermissionFlagsBits.Administrator
          )
        ) {
          return interaction.reply({
            content:
              "❌ You need Administrator permission to use `/embed`.",
            ephemeral: true
          });
        }

        return embed.handle(
          interaction
        );
      }

      /* =====================================================
         /APP
      ===================================================== */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName ===
          "app"
      ) {

        return applications.handle(
          interaction
        );
      }

      /* =====================================================
         APPLICATION INTERACTIONS
      ===================================================== */

      if (
        interaction.customId &&
        (
          interaction.customId.startsWith(
            "appsetup:"
          ) ||
          interaction.customId.startsWith(
            "application:"
          ) ||
          interaction.customId.startsWith(
            "appdm:"
          ) ||
          interaction.customId.startsWith(
            "app:"
          )
        )
      ) {

        return applications.handle(
          interaction
        );
      }

      /* =====================================================
         TICKET INTERACTIONS
      ===================================================== */

      if (
        interaction.isButton() ||
        interaction.isStringSelectMenu() ||
        interaction.isRoleSelectMenu() ||
        interaction.isChannelSelectMenu() ||
        interaction.isModalSubmit()
      ) {

        const id =
          interaction.customId ||
          "";

        if (
          id.startsWith("setup:")
        ) {
          return setup.handle(
            interaction
          );
        }

        if (
          id.startsWith("ticket:")
        ) {
          return tickets.handle(
            interaction
          );
        }
      }

    } catch (error) {

      console.error(
        "❌ Interaction error:",
        error
      );

      const response = {
        content:
          "❌ Something went wrong while processing that.",
        ephemeral: true
      };

      try {

        if (
          interaction.replied ||
          interaction.deferred
        ) {
          await interaction.followUp(
            response
          );
        } else {
          await interaction.reply(
            response
          );
        }

      } catch (replyError) {

        console.error(
          "❌ Could not send error message:",
          replyError
        );
      }
    }
  }
);

/* =========================================================
   DISCORD ERRORS
========================================================= */

client.on(
  Events.Error,
  error => {
    console.error(
      "❌ Discord error:",
      error
    );
  }
);

client.on(
  Events.Warn,
  warning => {
    console.warn(
      "⚠️ Discord warning:",
      warning
    );
  }
);

/* =========================================================
   PROCESS ERRORS
========================================================= */

process.on(
  "unhandledRejection",
  error => {
    console.error(
      "❌ Unhandled rejection:",
      error
    );
  }
);

process.on(
  "uncaughtException",
  error => {
    console.error(
      "❌ Uncaught exception:",
      error
    );
  }
);

/* =========================================================
   LOGIN
========================================================= */

client
  .login(
    process.env.DISCORD_TOKEN
  )
  .then(() => {
    console.log(
      "🔐 Discord login successful."
    );
  })
  .catch(error => {

    console.error(
      "❌ Discord login failed:",
      error
    );

    process.exit(1);
  });
