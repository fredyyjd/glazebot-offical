const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  ModalBuilder
} = require("discord.js");

const db = require("./db");
const { botEmbed } = require("./utils");

const setupSessions = new Map();
const dmSessions = new Map();

function setupKey(interaction) {
  return `${interaction.guildId}:${interaction.user.id}`;
}

function dmKey(userId, appId) {
  return `${userId}:${appId}`;
}

function cancelRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("appsetup:cancel")
      .setLabel("Cancel")
      .setEmoji("❌")
      .setStyle(ButtonStyle.Danger)
  );
}

function questionModal(number) {
  return new ModalBuilder()
    .setCustomId(`appsetup:question:${number}`)
    .setTitle(`Question ${number}`)
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("question")
          .setLabel("Question")
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder("Enter your question...")
          .setMaxLength(1000)
          .setRequired(true)
      )
    );
}

function optionsModal() {
  return new ModalBuilder()
    .setCustomId("appsetup:options")
    .setTitle("Selection Options")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("options")
          .setLabel("Options")
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder("Yes, No, Maybe")
          .setMaxLength(1000)
          .setRequired(true)
      )
    );
}

async function startSetup(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({
      content: "❌ Use `/app setup` inside a server.",
      ephemeral: true
    });
  }

  if (
    !interaction.memberPermissions?.has(
      PermissionFlagsBits.Administrator
    )
  ) {
    return interaction.reply({
      content: "❌ You need Administrator permission to use this.",
      ephemeral: true
    });
  }

  setupSessions.set(setupKey(interaction), {
    guildId: interaction.guildId,
    userId: interaction.user.id,
    questions: []
  });

  const modal = new ModalBuilder()
    .setCustomId("appsetup:basic")
    .setTitle("Application Setup")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("title")
          .setLabel("Application Title")
          .setStyle(TextInputStyle.Short)
          .setPlaceholder("Staff Application")
          .setMaxLength(256)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("description")
          .setLabel("Application Description")
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder("Explain what this application is for...")
          .setMaxLength(4000)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("count")
          .setLabel("Number of Questions (1-10)")
          .setStyle(TextInputStyle.Short)
          .setPlaceholder("5")
          .setMaxLength(2)
          .setRequired(true)
      )
    );

  return interaction.showModal(modal);
}

async function handleSetup(interaction) {
  const key = setupKey(interaction);
  const session = setupSessions.get(key);

  if (!session) {
    if (!interaction.replied && !interaction.deferred) {
      return interaction.reply({
        content: "❌ This setup session expired. Run `/app setup` again.",
        ephemeral: true
      });
    }

    return;
  }

  /*
   * =========================
   * BASIC SETUP MODAL
   * =========================
   */

  if (
    interaction.isModalSubmit() &&
    interaction.customId === "appsetup:basic"
  ) {
    const title = interaction.fields
      .getTextInputValue("title")
      .trim();

    const description = interaction.fields
      .getTextInputValue("description")
      .trim();

    const count = Number(
      interaction.fields.getTextInputValue("count")
    );

    if (!Number.isInteger(count) || count < 1 || count > 10) {
      return interaction.reply({
        content: "❌ The number of questions must be between 1 and 10.",
        ephemeral: true
      });
    }

    session.title = title;
    session.description = description;
    session.count = count;

    /*
     * IMPORTANT:
     * We CANNOT call showModal() here because this is
     * a modal submission.
     *
     * We send a button instead.
     */

    return interaction.reply({
      embeds: [
        botEmbed({
          title: "Application Questions",
          description:
            `**${title}**\n\n` +
            `You need to create **${count} question${count === 1 ? "" : "s"}**.\n\n` +
            `Click **Start** to create Question 1.`
        })
      ],
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("appsetup:startquestions")
            .setLabel("Start")
            .setEmoji("📝")
            .setStyle(ButtonStyle.Success),

          new ButtonBuilder()
            .setCustomId("appsetup:cancel")
            .setLabel("Cancel")
            .setEmoji("❌")
            .setStyle(ButtonStyle.Danger)
        )
      ],
      ephemeral: true
    });
  }

  /*
   * =========================
   * START QUESTIONS BUTTON
   * =========================
   */

  if (
    interaction.isButton() &&
    interaction.customId === "appsetup:startquestions"
  ) {
    return interaction.showModal(
      questionModal(1)
    );
  }

  /*
   * =========================
   * QUESTION MODAL
   * =========================
   */

  if (
    interaction.isModalSubmit() &&
    interaction.customId.startsWith("appsetup:question:")
  ) {
    const questionNumber = Number(
      interaction.customId.split(":").pop()
    );

    const question = interaction.fields
      .getTextInputValue("question")
      .trim();

    session.currentQuestion = {
      question,
      number: questionNumber
    };

    return interaction.reply({
      embeds: [
        botEmbed({
          title: `Question ${questionNumber}`,
          description:
            `**${question}**\n\n` +
            "Choose the type of answer applicants should give."
        })
      ],
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(
              `appsetup:type:sentence:${questionNumber}`
            )
            .setLabel("Sentence Answer")
            .setEmoji("✍️")
            .setStyle(ButtonStyle.Primary),

          new ButtonBuilder()
            .setCustomId(
              `appsetup:type:selection:${questionNumber}`
            )
            .setLabel("Selection")
            .setEmoji("🔽")
            .setStyle(ButtonStyle.Secondary),

          new ButtonBuilder()
            .setCustomId("appsetup:cancel")
            .setLabel("Cancel")
            .setEmoji("❌")
            .setStyle(ButtonStyle.Danger)
        )
      ],
      ephemeral: true
    });
  }

  /*
   * =========================
   * ANSWER TYPE
   * =========================
   */

  if (
    interaction.isButton() &&
    interaction.customId.startsWith("appsetup:type:")
  ) {
    const parts = interaction.customId.split(":");
    const type = parts[2];

    if (!session.currentQuestion) {
      return interaction.reply({
        content: "❌ This setup step expired.",
        ephemeral: true
      });
    }

    if (type === "selection") {
      session.currentQuestion.answerType = "selection";

      /*
       * This IS a button interaction,
       * so showModal() is allowed here.
       */

      return interaction.showModal(
        optionsModal()
      );
    }

    session.currentQuestion.answerType = "sentence";

    session.questions.push(
      session.currentQuestion
    );

    session.currentQuestion = null;

    return nextStep(
      interaction,
      session
    );
  }

  /*
   * =========================
   * SELECTION OPTIONS MODAL
   * =========================
   */

  if (
    interaction.isModalSubmit() &&
    interaction.customId === "appsetup:options"
  ) {
    if (!session.currentQuestion) {
      return interaction.reply({
        content: "❌ This setup step expired.",
        ephemeral: true
      });
    }

    const options = interaction.fields
      .getTextInputValue("options")
      .split(",")
      .map(x => x.trim())
      .filter(Boolean);

    if (options.length < 2 || options.length > 25) {
      return interaction.reply({
        content:
          "❌ You need between 2 and 25 options separated by commas.\n\n" +
          "Example: `Yes, No, Maybe`",
        ephemeral: true
      });
    }

    session.currentQuestion.answerType = "selection";
    session.currentQuestion.options = options;

    session.questions.push(
      session.currentQuestion
    );

    session.currentQuestion = null;

    return nextStep(
      interaction,
      session
    );
  }

  /*
   * =========================
   * NEXT QUESTION
   * =========================
   */

  if (
    interaction.isButton() &&
    interaction.customId === "appsetup:next"
  ) {
    if (session.questions.length < session.count) {
      return interaction.showModal(
        questionModal(
          session.questions.length + 1
        )
      );
    }

    return showDestination(
      interaction,
      session
    );
  }

  /*
   * =========================
   * CANCEL
   * =========================
   */

  if (
    interaction.isButton() &&
    interaction.customId === "appsetup:cancel"
  ) {
    setupSessions.delete(key);

    if (interaction.deferred || interaction.replied) {
      return interaction.editReply({
        content: "✅ Application setup cancelled.",
        embeds: [],
        components: []
      });
    }

    return interaction.update({
      content: "✅ Application setup cancelled.",
      embeds: [],
      components: []
    });
  }

  /*
   * =========================
   * DESTINATION CHANNEL
   * =========================
   */

  if (
    interaction.isChannelSelectMenu() &&
    interaction.customId === "appsetup:destination"
  ) {
    const channel = interaction.guild.channels.cache.get(
      interaction.values[0]
    );

    if (!channel || !channel.isTextBased()) {
      return interaction.reply({
        content: "❌ Please select a text channel.",
        ephemeral: true
      });
    }

    try {
      const appId = db.createApplication({
        guildId: interaction.guildId,
        name: session.title,
        description: session.description,
        destinationChannelId: channel.id,
        questions: session.questions
      });

      const panelEmbed = botEmbed({
        title: session.title,
        description: session.description
      });

      await interaction.channel.send({
        embeds: [panelEmbed],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`application:start:${appId}`)
              .setLabel("Apply")
              .setEmoji("📝")
              .setStyle(ButtonStyle.Success)
          )
        ]
      });

      setupSessions.delete(key);

      return interaction.update({
        embeds: [
          botEmbed({
            title: "✅ Application Created",
            description:
              `**${session.title}** has been created.\n\n` +
              `Applications will be sent to ${channel}.`
          })
        ],
        components: []
      });
    } catch (error) {
      console.error(
        "Application creation error:",
        error
      );

      return interaction.reply({
        content:
          "❌ I couldn't save the application. Check the Railway logs.",
        ephemeral: true
      });
    }
  }
}

/*
 * =========================
 * NEXT STEP
 * =========================
 */

async function nextStep(interaction, session) {
  if (
    session.questions.length <
    session.count
  ) {
    return interaction.reply({
      embeds: [
        botEmbed({
          title:
            `Question ${session.questions.length} Complete`,
          description:
            `Click **Next** to create question ` +
            `${session.questions.length + 1} of ${session.count}.`
        })
      ],
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("appsetup:next")
            .setLabel("Next")
            .setEmoji("➡️")
            .setStyle(ButtonStyle.Success),

          new ButtonBuilder()
            .setCustomId("appsetup:cancel")
            .setLabel("Cancel")
            .setEmoji("❌")
            .setStyle(ButtonStyle.Danger)
        )
      ],
      ephemeral: true
    });
  }

  return showDestination(
    interaction,
    session
  );
}

/*
 * =========================
 * DESTINATION
 * =========================
 */

async function showDestination(
  interaction,
  session
) {
  return interaction.reply({
    embeds: [
      botEmbed({
        title: "Application Destination",
        description:
          `You've finished all ${session.count} questions.\n\n` +
          "Now select the channel where completed applications should be sent."
      })
    ],
    components: [
      new ActionRowBuilder().addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId("appsetup:destination")
          .setPlaceholder(
            "Select application channel"
          )
          .setChannelTypes(0)
      ),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("appsetup:cancel")
          .setLabel("Cancel")
          .setEmoji("❌")
          .setStyle(ButtonStyle.Danger)
      )
    ],
    ephemeral: true
  });
}

/*
 * =========================
 * START APPLICATION
 * =========================
 */

async function startApplication(
  interaction,
  appId
) {
  const app = db.getApplication(
    appId,
    interaction.guildId
  );

  if (!app) {
    return interaction.reply({
      content:
        "❌ This application no longer exists.",
      ephemeral: true
    });
  }

  try {
    const dm =
      await interaction.user.createDM();

    const session = {
      appId,
      guildId: interaction.guildId,
      userId: interaction.user.id,
      index: 0,
      answers: []
    };

    dmSessions.set(
      dmKey(
        interaction.user.id,
        appId
      ),
      session
    );

    await sendQuestion(
      dm,
      app,
      session
    );

    return interaction.reply({
      content:
        "📬 Check your DMs to complete the application!",
      ephemeral: true
    });
  } catch (error) {
    console.error(
      "Application DM error:",
      error
    );

    return interaction.reply({
      content:
        "❌ I couldn't DM you. Please enable DMs from server members.",
      ephemeral: true
    });
  }
}

/*
 * =========================
 * SEND QUESTION
 * =========================
 */

async function sendQuestion(
  dm,
  app,
  session
) {
  const question =
    app.questions[session.index];

  if (!question) {
    return finishApplication(
      dm,
      app,
      session
    );
  }

  const embed =
    botEmbed({
      title:
        `${app.name} — Question ` +
        `${session.index + 1}/${app.questions.length}`,
      description:
        question.question
    });

  if (
    question.answerType ===
    "selection"
  ) {
    const menu =
      new StringSelectMenuBuilder()
        .setCustomId(
          `appdm:select:${app.id}:${session.index}`
        )
        .setPlaceholder(
          "Select your answer..."
        )
        .addOptions(
          question.options.map(
            (option, index) => ({
              label:
                option.slice(0, 100),
              value:
                String(index)
            })
          )
        );

    return dm.send({
      embeds: [embed],
      components: [
        new ActionRowBuilder()
          .addComponents(menu),
        new ActionRowBuilder()
          .addComponents(
            new ButtonBuilder()
              .setCustomId(
                `appdm:cancel:${app.id}`
              )
              .setLabel("Cancel")
              .setEmoji("❌")
              .setStyle(
                ButtonStyle.Danger
              )
          )
      ]
    });
  }

  return dm.send({
    embeds: [embed],
    components: [
      new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(
              `appdm:cancel:${app.id}`
            )
            .setLabel("Cancel")
            .setEmoji("❌")
            .setStyle(
              ButtonStyle.Danger
            )
        )
    ]
  });
}

/*
 * =========================
 * SELECTION ANSWER
 * =========================
 */

async function handleSelection(
  interaction
) {
  const parts =
    interaction.customId.split(":");

  const appId =
    Number(parts[2]);

  const index =
    Number(parts[3]);

  const key =
    dmKey(
      interaction.user.id,
      appId
    );

  const session =
    dmSessions.get(key);

  if (
    !session ||
    session.index !== index
  ) {
    return interaction.reply({
      content:
        "❌ This application session has expired.",
      ephemeral: true
    });
  }

  const app =
    db.getApplication(
      appId,
      session.guildId
    );

  if (!app) {
    dmSessions.delete(key);

    return interaction.reply({
      content:
        "❌ This application no longer exists.",
      ephemeral: true
    });
  }

  const question =
    app.questions[index];

  const answer =
    question.options[
      Number(interaction.values[0])
    ];

  session.answers.push({
    question:
      question.question,
    answer
  });

  session.index++;

  await interaction.update({
    embeds: [
      botEmbed({
        description:
          "✅ Answer saved!"
      })
    ],
    components: []
  });

  return sendQuestion(
    interaction.channel,
    app,
    session
  );
}

/*
 * =========================
 * CANCEL APPLICATION
 * =========================
 */

async function handleCancel(
  interaction
) {
  const appId =
    Number(
      interaction.customId
        .split(":")[2]
    );

  const key =
    dmKey(
      interaction.user.id,
      appId
    );

  dmSessions.delete(key);

  return interaction.update({
    embeds: [
      botEmbed({
        title:
          "❌ Application Cancelled",
        description:
          "Your application has been cancelled."
      })
    ],
    components: []
  });
}

/*
 * =========================
 * DM SENTENCE ANSWERS
 * =========================
 */

async function handleDmMessage(message) {
  try {
    if (message.author.bot) {
      return;
    }

    if (message.guild) {
      return;
    }

    const userId = message.author.id;

    console.log(
      `📩 DM received from ${userId}: ${message.content}`
    );

    const userSessions = [];

    for (const [key, session] of dmSessions.entries()) {
      if (session.userId === userId) {
        userSessions.push([key, session]);
      }
    }

    if (userSessions.length === 0) {
      console.log(
        `⚠️ No application session found for ${userId}`
      );
      return;
    }

    const [key, session] = userSessions[0];

    const app = db.getApplication(
      session.appId,
      session.guildId
    );

    if (!app) {
      console.log(
        `❌ Application ${session.appId} no longer exists`
      );

      dmSessions.delete(key);

      await message.channel.send({
        embeds: [
          botEmbed({
            title: "❌ Application Error",
            description:
              "This application no longer exists."
          })
        ]
      });

      return;
    }

    const question = app.questions[session.index];

    if (!question) {
      console.log(
        `✅ No more questions for application ${app.id}`
      );

      return finishApplication(
        message.channel,
        app,
        session
      );
    }

    if (question.answerType !== "sentence") {
      console.log(
        `⚠️ Expected selection answer, not sentence`
      );
      return;
    }

    const answer = message.content.trim();

    if (!answer) {
      return message.channel.send({
        content: "❌ Please enter an answer."
      });
    }

    session.answers.push({
      question: question.question,
      answer: answer
    });

    console.log(
      `✅ Answer saved for question ${session.index + 1}`
    );

    session.index++;

    console.log(
      `➡️ Moving to question ${session.index + 1}`
    );

    return sendQuestion(
      message.channel,
      app,
      session
    );

  } catch (error) {
    console.error(
      "❌ DM application answer error:",
      error
    );

    await message.channel.send({
      embeds: [
        botEmbed({
          title: "❌ Application Error",
          description:
            "Something went wrong while processing your answer. Please start the application again."
        })
      ]
    }).catch(() => {});
  }
}

/*
 * =========================
 * FINISH APPLICATION
 * =========================
 */

async function finishApplication(
  dm,
  app,
  session
) {
  const guild =
    dm.client.guilds.cache.get(
      session.guildId
    );

  if (!guild) {
    return dm.send({
      embeds: [
        botEmbed({
          title:
            "❌ Application Error",
          description:
            "I couldn't find the server this application belongs to."
        })
      ]
    });
  }

  const channel =
    guild.channels.cache.get(
      app.destination_channel_id
    );

  const embed =
    new EmbedBuilder()
      .setTitle(
        `📝 ${app.name}`
      )
      .setDescription(
        `Application from ${dm.recipient}`
      )
      .addFields(
        session.answers.map(
          (item, index) => ({
            name:
              `${index + 1}. ${item.question}`
                .slice(0, 256),
            value:
              String(item.answer)
                .slice(0, 1024)
          })
        )
      )
      .setFooter({
        text: "dc in bio"
      })
      .setTimestamp();

  if (
    channel?.isTextBased()
  ) {
    await channel.send({
      embeds: [embed],
      components: [
        new ActionRowBuilder()
          .addComponents(
            new ButtonBuilder()
              .setCustomId(
                `app:accept:${session.userId}:${app.id}`
              )
              .setLabel("Accept")
              .setStyle(
                ButtonStyle.Success
              ),

            new ButtonBuilder()
              .setCustomId(
                `app:deny:${session.userId}:${app.id}`
              )
              .setLabel("Deny")
              .setStyle(
                ButtonStyle.Danger
              )
          )
      ]
    });
  }

  dmSessions.delete(
    dmKey(
      session.userId,
      session.appId
    )
  );

  return dm.send({
    embeds: [
      botEmbed({
        title:
          "✅ Application Submitted",
        description:
          `Your **${app.name}** application has been submitted successfully.`
      })
    ],
    components: []
  });
}

/*
 * =========================
 * MAIN HANDLER
 * =========================
 */

async function handle(
  interaction
) {
  /*
   * /app setup
   */

  if (
    interaction.isChatInputCommand() &&
    interaction.commandName === "app"
  ) {
    if (
      interaction.options.getSubcommand() ===
      "setup"
    ) {
      return startSetup(
        interaction
      );
    }
  }

  /*
   * Apply button
   */

  if (
    interaction.isButton() &&
    interaction.customId.startsWith(
      "application:start:"
    )
  ) {
    return startApplication(
      interaction,
      Number(
        interaction.customId
          .split(":")
          .pop()
      )
    );
  }

  /*
   * Cancel application
   */

  if (
    interaction.isButton() &&
    interaction.customId.startsWith(
      "appdm:cancel:"
    )
  ) {
    return handleCancel(
      interaction
    );
  }

  /*
   * Selection answer
   */

  if (
    interaction.isStringSelectMenu() &&
    interaction.customId.startsWith(
      "appdm:select:"
    )
  ) {
    return handleSelection(
      interaction
    );
  }

  /*
   * Setup interactions
   */

  if (
    interaction.customId?.startsWith(
      "appsetup:"
    )
  ) {
    return handleSetup(
      interaction
    );
  }

  /*
   * Accept / Deny
   */

  if (
    interaction.isButton() &&
    (
      interaction.customId.startsWith(
        "app:accept:"
      ) ||
      interaction.customId.startsWith(
        "app:deny:"
      )
    )
  ) {
    const parts =
      interaction.customId.split(":");

    const decision =
      parts[1];

    const userId =
      parts[2];

    if (
      !interaction.memberPermissions?.has(
        PermissionFlagsBits.ManageChannels
      )
    ) {
      return interaction.reply({
        content:
          "❌ You need Manage Channels to manage applications.",
        ephemeral: true
      });
    }

    await interaction.update({
      components: []
    });

    const user =
      await interaction.client.users
        .fetch(userId)
        .catch(() => null);

    if (user) {
      await user.send({
        embeds: [
          botEmbed({
            title:
              decision === "accept"
                ? "✅ Application Accepted"
                : "❌ Application Denied",
            description:
              `Your application has been **${
                decision === "accept"
                  ? "accepted"
                  : "denied"
              }**.`
          })
        ]
      }).catch(() => {});
    }

    return;
  }
}

module.exports = {
  handle,
  handleDmMessage,
  startSetup
};
