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
  Routes
} = require("discord.js");

const setup = require("./setupWizard");
const tickets = require("./tickets");
const embed = require("./embed");
const backups = require("./backups");
const analytics = require("./analytics");
const makeRole = require("./makeRole");
const commands = require("./commands");

if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
  console.error("❌ DISCORD_TOKEN and CLIENT_ID are required.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.MessageContent
  ]
});

/* =========================
   BOT STATUS
========================= */

function updateBotStatus() {
  if (!client.user) {
    return;
  }

  client.user.setPresence({
    status: "dnd",

    activities: [
      {
        name: "/help | glazebot.netlify.app",
        type: ActivityType.Watching
      }
    ]
  });

  console.log(
    `👀 Watching ${client.guilds.cache.size} server(s).`
  );
}

/* =========================
   REGISTER COMMANDS
========================= */

async function registerCommands() {
  try {

    const rest = new REST({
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
      "✅ Registered /setup /embed /help /backup /analytics /make"
    );

  } catch (error) {

    console.error(
      "❌ Failed to register slash commands:",
      error
    );

  }
}

/* =========================
   READY
========================= */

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

/* =========================
   SERVER JOIN
========================= */

client.on(
  Events.GuildCreate,
  guild => {

    console.log(
      `➕ Joined ${guild.name} (${guild.id})`
    );

    updateBotStatus();

  }
);

/* =========================
   SERVER LEAVE
========================= */

client.on(
  Events.GuildDelete,
  guild => {

    console.log(
      `➖ Left ${guild.name} (${guild.id})`
    );

    updateBotStatus();

  }
);

/* =========================
   ANALYTICS
========================= */

client.on(
  Events.MessageCreate,
  message => {

    if (
      !message.guild ||
      message.author.bot
    ) {
      return;
    }

    analytics
      .recordMessage(
        message.guild.id,
        message.author.id
      )
      .catch(error => {
        console.error(
          "❌ Analytics message error:",
          error
        );
      });

    if (makeRole.matchesPrefix(message)) {
      makeRole
        .handleMessage(message)
        .catch(error => {
          console.error(
            "❌ v!make role error:",
            error
          );
        });
    }

  }
);

client.on(
  Events.GuildMemberAdd,
  member => {

    analytics
      .recordMemberJoin(
        member.guild.id,
        member.id
      )
      .catch(error => {
        console.error(
          "❌ Analytics join error:",
          error
        );
      });

  }
);

client.on(
  Events.GuildMemberRemove,
  member => {

    analytics
      .recordMemberLeave(
        member.guild.id,
        member.id
      )
      .catch(error => {
        console.error(
          "❌ Analytics leave error:",
          error
        );
      });

  }
);

/* =========================
   INTERACTIONS
========================= */

client.on(
  Events.InteractionCreate,
  async interaction => {

    try {

      /* =========================
         HELP
      ========================= */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "help"
      ) {

        const helpEmbed =
          new EmbedBuilder()
            .setTitle("📚 Glaze Bot Help")
            .setDescription(
              "Select a feature below to see a quick guide."
            )
            .setFooter({
              text: "Glaze Bot"
            });

        const menu =
          new StringSelectMenuBuilder()
            .setCustomId("help:menu")
            .setPlaceholder(
              "Select a feature..."
            )
            .addOptions(

              {
                label: "Tickets",
                description:
                  "Learn how to set up tickets.",
                value: "tickets",
                emoji: "🎫"
              },

              {
                label: "Embeds",
                description:
                  "Learn how to send embeds.",
                value: "embeds",
                emoji: "📢"
              },

              {
                label: "Backups",
                description:
                  "Learn how to create backups.",
                value: "backups",
                emoji: "💾"
              },

              {
                label: "Analytics",
                description:
                  "Learn how to view analytics.",
                value: "analytics",
                emoji: "📊"
              }

            );

        return interaction.reply({

          embeds: [
            helpEmbed
          ],

          components: [
            new ActionRowBuilder()
              .addComponents(menu)
          ],

          ephemeral: true

        });

      }

      /* =========================
         HELP MENU
      ========================= */

      if (
        interaction.isStringSelectMenu() &&
        interaction.customId === "help:menu"
      ) {

        const selected =
          interaction.values[0];

        let help;

        /* TICKETS */

        if (
          selected === "tickets"
        ) {

          help =
            new EmbedBuilder()
              .setTitle("🎫 Tickets")
              .setDescription(
                "**1.** Use `/setup`.\n" +
                "**2.** Enter your panel title and description.\n" +
                "**3.** Choose Buttons or Dropdown.\n" +
                "**4.** Add your ticket options.\n" +
                "**5.** Choose categories if needed.\n" +
                "**6.** Choose staff and transcript settings.\n" +
                "**7.** Publish the panel.\n\n" +
                "🎉 Your ticket system is ready!"
              )
              .setFooter({
                text: "Glaze Bot"
              });

        }

        /* EMBEDS */

        if (
          selected === "embeds"
        ) {

          help =
            new EmbedBuilder()
              .setTitle("📢 Embeds")
              .setDescription(
                "**1.** Use `/embed`.\n" +
                "**2.** Enter your `message`.\n" +
                "**3.** Add a `title` if you want one.\n" +
                "**4.** Set `plain_text` to **True** for normal text.\n\n" +

                "**Embed:**\n" +
                "`/embed message: Welcome! title: Welcome`\n\n" +

                "**Plain text:**\n" +
                "`/embed message: Welcome! plain_text: True`"
              )
              .setFooter({
                text: "Glaze Bot"
              });

        }

        /* BACKUPS */

        if (
          selected === "backups"
        ) {

          help =
            new EmbedBuilder()
              .setTitle("💾 Backups")
              .setDescription(
                "**1.** Use `/backup create` to save your server.\n" +
                "**2.** Use `/backup list` to see your backups.\n" +
                "**3.** Use `/backup restore id:ID` to restore one.\n" +
                "**4.** Use `/backup delete id:ID` to remove one.\n\n" +

                "Backups save server roles, channels, categories and permissions.\n\n" +

                "⚠️ Restore does **not** delete extra channels or roles."
              )
              .setFooter({
                text: "Glaze Bot"
              });

        }

        /* ANALYTICS */

        if (
          selected === "analytics"
        ) {

          help =
            new EmbedBuilder()
              .setTitle("📊 Analytics")
              .setDescription(
                "**1.** Use `/analytics overview` for an overview.\n" +
                "**2.** Use `/analytics weekly` for the last 7 days.\n\n" +

                "Glaze tracks message activity, active members and member joins/leaves.\n\n" +

                "🔒 Analytics stores activity counts, not message contents."
              )
              .setFooter({
                text: "Glaze Bot"
              });

        }

        return interaction.update({

          embeds: [
            help
          ],

          components: []

        });

      }

      /* =========================
         SETUP
      ========================= */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "setup"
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

      /* =========================
         EMBED
      ========================= */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "embed"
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

      /* =========================
         BACKUP
      ========================= */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "backup"
      ) {

        if (
          !interaction.inGuild()
        ) {

          return interaction.reply({
            content:
              "❌ `/backup` can only be used inside a server.",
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
              "❌ You need Administrator permission to use `/backup`.",
            ephemeral: true
          });

        }

        return backups.handle(
          interaction
        );

      }

      /* =========================
         ANALYTICS
      ========================= */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "analytics"
      ) {

        if (
          !interaction.inGuild()
        ) {

          return interaction.reply({
            content:
              "❌ `/analytics` can only be used inside a server.",
            ephemeral: true
          });

        }

        if (
          !interaction.memberPermissions?.has(
            PermissionFlagsBits.ManageGuild
          )
        ) {

          return interaction.reply({
            content:
              "❌ You need Manage Server permission to use `/analytics`.",
            ephemeral: true
          });

        }

        return analytics.handle(
          interaction
        );

      }

      /* =========================
         MAKE ROLE
      ========================= */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "make"
      ) {

        return await makeRole.handle(
          interaction
        );

      }

      /* =========================
         MAKE ROLE PASSWORD MODAL
      ========================= */

      if (
        interaction.isModalSubmit() &&
        interaction.customId.startsWith("make:")
      ) {

        return await makeRole.handleModal(
          interaction
        );

      }

      if (
        interaction.isButton() &&
        interaction.customId.startsWith("make:")
      ) {

        return await makeRole.handleButton(
          interaction
        );

      }

      /* =========================
         TICKET / SETUP INTERACTIONS
      ========================= */

      if (
        interaction.isButton() ||
        interaction.isStringSelectMenu() ||
        interaction.isRoleSelectMenu() ||
        interaction.isChannelSelectMenu() ||
        interaction.isModalSubmit()
      ) {

        const id =
          interaction.customId || "";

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

/* =========================
   ERROR HANDLING
========================= */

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

/* =========================
   LOGIN
========================= */

client.login(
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
