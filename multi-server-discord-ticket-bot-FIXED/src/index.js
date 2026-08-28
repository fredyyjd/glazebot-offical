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

if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
  console.error("❌ DISCORD_TOKEN and CLIENT_ID are required.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.MessageContent
  ]
});

/* =========================
   COMMANDS
========================= */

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
    .toJSON(),

  new SlashCommandBuilder()
    .setName("help")
    .setDescription("Learn how to use Glaze Bot")
    .toJSON(),

  new SlashCommandBuilder()
    .setName("app")
    .setDescription("Application commands")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName("setup")
        .setDescription("Set up an application")
    )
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
        name: "/help | glazebotoffical.netlify.app",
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

        const helpEmbed =
          new EmbedBuilder()
            .setTitle("📚 Glaze Bot Help")
            .setDescription(
              "Select a feature below to see a step-by-step guide."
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
              },

              {
                label: "Applications",
                description:
                  "Learn how to create and use applications.",
                value: "applications",
                emoji: "📝"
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
           TICKET HELP
        ========================= */

        if (selected === "setup") {

          const help =
            new EmbedBuilder()
              .setTitle("🎫 Ticket Setup")
              .setDescription(
                "**Step 1 — Start Setup**\n" +
                "Use `/setup` in your server.\n\n" +

                "**Step 2 — Panel**\n" +
                "Enter your ticket panel title and description.\n\n" +

                "**Step 3 — Ticket Style**\n" +
                "Choose **Buttons** or **Dropdown**.\n\n" +

                "**Step 4 — Options**\n" +
                "Create your first ticket option. The first option is required. " +
                "You can add up to 10 more optional options.\n\n" +

                "**Step 5 — Categories**\n" +
                "Choose where each type of ticket should be created. " +
                "Categories are optional.\n\n" +

                "**Step 6 — Settings**\n" +
                "Choose your transcript channel, staff role and maximum open tickets per user.\n\n" +

                "**Step 7 — Publish**\n" +
                "Review your setup and publish the panel.\n\n" +

                "🎉 Your ticket panel is ready!"
              )
              .setFooter({
                text: "dc in bio"
              });

          return interaction.update({
            embeds: [help],
            components: []
          });
        }

        /* =========================
           EMBED HELP
        ========================= */

        if (selected === "embed") {

          const help =
            new EmbedBuilder()
              .setTitle("📢 Embeds")
              .setDescription(
                "**Step 1 — Start the command**\n" +
                "Use `/embed`.\n\n" +

                "**Step 2 — Message**\n" +
                "Enter the message you want the bot to send.\n\n" +

                "**Step 3 — Title**\n" +
                "The title is optional. Leave it empty if you don't want one.\n\n" +

                "**Step 4 — Plain Text**\n" +
                "Set `plain_text` to **True** to send a normal message instead of an embed.\n\n" +

                "**Embed example:**\n" +
                "`/embed message: Welcome to the server! title: Welcome`\n\n" +

                "**Plain text example:**\n" +
                "`/embed message: Welcome everyone! plain_text: True`"
              )
              .setFooter({
                text: "dc in bio"
              });

          return interaction.update({
            embeds: [help],
            components: []
          });
        }

        /* =========================
           APPLICATION HELP
        ========================= */

        if (selected === "applications") {

          const help =
            new EmbedBuilder()
              .setTitle("📝 Applications")
              .setDescription(
                "**Step 1 — Start Setup**\n" +
                "Use `/app setup` in your server.\n\n" +

                "**Step 2 — Application Details**\n" +
                "Enter the application title, description and number of questions.\n\n" +

                "**Step 3 — Questions**\n" +
                "Create each question one at a time.\n\n" +

                "**Step 4 — Answer Type**\n" +
                "Choose **Sentence Answer** for written answers or **Selection** for choices such as Yes/No.\n\n" +

                "**Step 5 — Selection Options**\n" +
                "If you choose Selection, enter the options separated by commas.\n" +
                "Example: `Yes, No, Maybe`\n\n" +

                "**Step 6 — Destination**\n" +
                "Choose the channel where completed applications should be sent.\n\n" +

                "**Step 7 — Publish**\n" +
                "The bot creates an application panel with an **Apply** button.\n\n" +

                "**Step 8 — Applicant**\n" +
                "When someone clicks Apply, the bot DMs them and asks each question.\n\n" +

                "**Step 9 — Cancel**\n" +
                "Applicants can press **Cancel** at any time to stop their application.\n\n" +

                "**Step 10 — Review**\n" +
                "When finished, the completed application is sent to your selected channel with **Accept** and **Deny** buttons.\n\n" +

                "🎉 That's it!"
              )
              .setFooter({
                text: "dc in bio"
              });

          return interaction.update({
            embeds: [help],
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
              "❌ You need Administrator permission to use `/setup`.",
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
              "❌ You need Administrator permission to use `/embed`.",
            ephemeral: true
          });
        }

        return embed.handle(interaction);
      }

      /* =========================
         /APP
      ========================= */

      if (
        interaction.isChatInputCommand() &&
        interaction.commandName === "app"
      ) {

        return applications.handle(interaction);
      }

      /* =========================
         APPLICATION INTERACTIONS
      ========================= */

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

      /* =========================
         TICKET INTERACTIONS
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

        if (id.startsWith("setup:")) {
          return setup.handle(interaction);
        }

        if (id.startsWith("ticket:")) {
          return tickets.handle(interaction);
        }
      }

    } catch (error) {

      console.error(
        "❌ Interaction error:",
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

/* =========================
   LOGIN
========================= */

client.on(
  Events.Error,
  error => {
    console.error(
      "❌ Discord client error:",
      error
    );
  }
);

client.login(
  process.env.DISCORD_TOKEN
);
