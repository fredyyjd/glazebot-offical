require("dotenv").config();

const {
  Client,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
  ActivityType,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  EmbedBuilder
} = require("discord.js");

const setup = require("./setupWizard");
const tickets = require("./tickets");
const { botEmbed } = require("./utils");

if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
  console.error("❌ Missing DISCORD_TOKEN or CLIENT_ID.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages
  ]
});

/* =========================
   SLASH COMMANDS
========================= */

const commands = [
  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Set up the ticket panel")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("embed")
    .setDescription("Send an embed or plain text message")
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
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("help")
    .setDescription("Get help using the bot")
    .toJSON()
];

/* =========================
   BOT STATUS
========================= */

function updateBotStatus() {
  if (!client.user) return;

  const serverCount = client.guilds.cache.size;

  client.user.setPresence({
    status: "online",
    activities: [
      {
        name: `${serverCount} server${serverCount === 1 ? "" : "s"}`,
        type: ActivityType.Watching
      }
    ]
  });

  console.log(`👀 Watching ${serverCount} server(s).`);
}

/* =========================
   REGISTER COMMANDS
========================= */

async function registerCommands() {
  try {
    const rest = new REST({
      version: "10"
    }).setToken(process.env.DISCORD_TOKEN);

    await rest.put(
      Routes.applicationCommands(
        process.env.CLIENT_ID
      ),
      {
        body: commands
      }
    );

    console.log("✅ Global slash commands registered.");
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
  async clientUser => {
    console.log(
      `✅ Logged in as ${clientUser.user.tag}`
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
   INTERACTIONS
========================= */

client.on(
  Events.InteractionCreate,
  async interaction => {

    try {

      /* =========================
         /HELP
      ========================= */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "help"
      ) {

        const helpEmbed = new EmbedBuilder()
          .setTitle("📚 Glaze Bot Help")
          .setDescription(
            "Select an option below to see how to use that feature."
          )
          .setFooter({
            text: "dc in bio"
          });

        const menu =
          new StringSelectMenuBuilder()
            .setCustomId("help:menu")
            .setPlaceholder(
              "Select what you need help with..."
            )
            .addOptions(
              {
                label: "Ticket Setup",
                description:
                  "Learn how to set up your ticket panel.",
                value: "setup",
                emoji: "🎫"
              },
              {
                label: "Embeds",
                description:
                  "Learn how to send embeds or plain text.",
                value: "embed",
                emoji: "📢"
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

      /* =========================
         HELP DROPDOWN
      ========================= */

      if (
        interaction.isStringSelectMenu() &&
        interaction.customId === "help:menu"
      ) {

        const selected =
          interaction.values[0];

        /* =========================
           SETUP HELP
        ========================= */

        if (selected === "setup") {

          const embed =
            new EmbedBuilder()
              .setTitle("🎫 Ticket Setup")
              .setDescription(
                "**Step 1 — Start Setup**\n" +
                "Use `/setup` in your server.\n\n" +

                "**Step 2 — Panel**\n" +
                "Enter the panel title and description.\n\n" +

                "**Step 3 — Ticket Style**\n" +
                "Choose whether your ticket options use **buttons** or a **dropdown**.\n\n" +

                "**Step 4 — Ticket Options**\n" +
                "Add your first ticket option. The first option is required. " +
                "You can then add up to 10 additional optional options.\n\n" +

                "**Step 5 — Category**\n" +
                "Choose the category where tickets of that type should be created. " +
                "The category is optional.\n\n" +

                "**Step 6 — Ticket Settings**\n" +
                "Choose the transcript channel, staff role and maximum number of tickets " +
                "a user can have open.\n\n" +

                "**Step 7 — Publish**\n" +
                "Review everything and publish your ticket panel.\n\n" +

                "🎉 Your ticket panel is now ready!"
              )
              .setFooter({
                text: "dc in bio"
              });

          return interaction.update({
            embeds: [embed],
            components: []
          });
        }

        /* =========================
           EMBED HELP
        ========================= */

        if (selected === "embed") {

          const embed =
            new EmbedBuilder()
              .setTitle("📢 Embeds")
              .setDescription(
                "**Step 1 — Start the command**\n" +
                "Use `/embed`.\n\n" +

                "**Step 2 — Add your message**\n" +
                "The `message` option is required. This is the main text inside your embed.\n\n" +

                "**Step 3 — Add a title**\n" +
                "The `title` option is optional. Leave it empty if you don't want a title.\n\n" +

                "**Step 4 — Choose plain text**\n" +
                "Set `plain_text` to **True** if you want the bot to send a normal message instead of an embed.\n\n" +

                "**Example embed:**\n" +
                "`/embed title: Welcome message: Welcome to the server!`\n\n" +

                "**Example plain text:**\n" +
                "`/embed message: Welcome everyone! plain_text: True`\n\n" +

                "💡 Only users with **Administrator** permission can use `/embed`."
              )
              .setFooter({
                text: "dc in bio"
              });

          return interaction.update({
            embeds: [embed],
            components: []
          });
        }
      }

      /* =========================
         /SETUP
      ========================= */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "setup"
      ) {

        if (!interaction.inGuild()) {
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
              "❌ You need **Administrator** permission to use `/setup`.",
            ephemeral: true
          });
        }

        return setup.start(interaction);
      }

      /* =========================
         /EMBED
      ========================= */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "embed"
      ) {

        if (!interaction.inGuild()) {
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
              "❌ You need **Administrator** permission to use `/embed`.",
            ephemeral: true
          });
        }

        const message =
          interaction.options.getString(
            "message",
            true
          );

        const title =
          interaction.options.getString(
            "title"
          );

        const plainText =
          interaction.options.getBoolean(
            "plain_text"
          ) || false;

        /* =========================
           PLAIN TEXT
        ========================= */

        if (plainText) {

          await interaction.channel.send({
            content: message
          });

          return interaction.reply({
            content:
              "✅ Plain text message sent!",
            ephemeral: true
          });
        }

        /* =========================
           EMBED
        ========================= */

        const embed = botEmbed({
          title: title || null,
          description: message
        });

        await interaction.channel.send({
          embeds: [embed]
        });

        return interaction.reply({
          content:
            "✅ Embed sent!",
          ephemeral: true
        });
      }

      /* =========================
         IGNORE DMS
      ========================= */

      if (!interaction.inGuild()) {
        return;
      }

      /* =========================
         TICKET INTERACTIONS
      ========================= */

      if (
        interaction.isButton() ||
        interaction.isStringSelectMenu() ||
        interaction.isRoleSelectMenu() ||
        interaction.isModalSubmit()
      ) {

        const customId =
          interaction.customId || "";

        if (
          customId.startsWith("setup:")
        ) {
          return setup.handle(interaction);
        }

        if (
          customId.startsWith("ticket:")
        ) {
          return tickets.handle(interaction);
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
   DISCORD ERRORS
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

/* =========================
   PROCESS ERRORS
========================= */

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

client
  .login(process.env.DISCORD_TOKEN)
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
