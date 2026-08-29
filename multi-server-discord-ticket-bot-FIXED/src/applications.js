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
  ModalBuilder,
  ChannelType
} = require("discord.js");

const db = require("./db");
const { botEmbed } = require("./utils");

const setupSessions = new Map();
const dmSessions = new Map();

/* =========================================================
   SESSION HELPERS
========================================================= */

function setupKey(interaction) {
  return `${interaction.guildId}:${interaction.user.id}`;
}

function dmKey(userId, appId) {
  return `${userId}:${appId}`;
}

/* =========================================================
   CANCEL BUTTON
========================================================= */

function cancelRow(appId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`appdm:cancel:${appId}`)
      .setLabel("Cancel")
      .setEmoji("❌")
      .setStyle(ButtonStyle.Danger)
  );
}

/* =========================================================
   SETUP MODALS
========================================================= */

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

/* =========================================================
   APPLICANT ANSWER MODAL
========================================================= */

function answerModal(appId, index, question) {
  return new ModalBuilder()
    .setCustomId(`appdm:answer:${appId}:${index}`)
    .setTitle(`Question ${index + 1}`)
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("answer")
          .setLabel("Your Answer")
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder(
            question.question.slice(0, 100)
          )
          .setMaxLength(4000)
          .setRequired(true)
      )
    );
}

/* =========================================================
   START APPLICATION SETUP
========================================================= */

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
      content:
        "❌ You need **Administrator** permission to use this.",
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
          .setPlaceholder(
            "Explain what this application is for..."
          )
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

/* =========================================================
   HANDLE SETUP
========================================================= */

async function handleSetup(interaction) {
  const session = setupSessions.get(
    setupKey(interaction)
  );

  if (!session) {
    return interaction.reply({
      content:
        "❌ This setup session expired. Run `/app setup` again.",
      ephemeral: true
    });
  }

  /* =======================================================
     BASIC SETUP
  ======================================================= */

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

    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > 10
    ) {
      return interaction.reply({
        content:
          "❌ The number of questions must be between **1 and 10**.",
        ephemeral: true
      });
    }

    session.title = title;
    session.description = description;
    session.count = count;

    /*
     * IMPORTANT:
     * A modal submission cannot open another modal directly
     * in some Discord.js versions.
     *
     * We reply first, then the user presses Next.
     */

    return interaction.reply({
      embeds: [
        botEmbed({
          title: "Application Setup",
          description:
            `Application: **${title}**\n\n` +
            `You need to create **${count} question(s)**.\n\n` +
            "Click **Start Questions** to create Question 1."
        })
      ],
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("appsetup:startquestions")
            .setLabel("Start Questions")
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

  /* =======================================================
     START QUESTIONS
  ======================================================= */

  if (
    interaction.isButton() &&
    interaction.customId === "appsetup:startquestions"
  ) {
    return interaction.showModal(
      questionModal(1)
    );
  }

  /* =======================================================
     QUESTION CREATED
  ======================================================= */

  if (
    interaction.isModalSubmit() &&
    interaction.customId.startsWith(
      "appsetup:question:"
    )
  ) {
    const questionNumber = Number(
      interaction.customId.split(":").pop()
    );

    const question = interaction.fields
      .getTextInputValue("question")
      .trim();

    if (!question) {
      return interaction.reply({
        content:
          "❌ The question cannot be empty.",
        ephemeral: true
      });
    }

    session.currentQuestion = {
      question,
      number: questionNumber
    };

    return interaction.reply({
      embeds: [
        botEmbed({
          title: `Question ${questionNumber}`,
          description:
            `**${question}**\n\nChoose the type of answer applicants should give.`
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

  /* =======================================================
     ANSWER TYPE
  ======================================================= */

  if (
    interaction.isButton() &&
    interaction.customId.startsWith(
      "appsetup:type:"
    )
  ) {
    const parts =
      interaction.customId.split(":");

    const type = parts[2];

    if (!session.currentQuestion) {
      return interaction.reply({
        content:
          "❌ This setup step expired.",
        ephemeral: true
      });
    }

    /* SENTENCE */

    if (type === "sentence") {
      session.currentQuestion.answerType =
        "sentence";

      session.questions.push(
        session.currentQuestion
      );

      session.currentQuestion = null;

      return nextStep(
        interaction,
        session
      );
    }

    /* SELECTION */

    if (type === "selection") {
      session.currentQuestion.answerType =
        "selection";

      return interaction.showModal(
        optionsModal()
      );
    }
  }

  /* =======================================================
     SELECTION OPTIONS
  ======================================================= */

  if (
    interaction.isModalSubmit() &&
    interaction.customId ===
      "appsetup:options"
  ) {
    if (!session.currentQuestion) {
      return interaction.reply({
        content:
          "❌ This setup step expired.",
        ephemeral: true
      });
    }

    const options = interaction.fields
      .getTextInputValue("options")
      .split(",")
      .map(x => x.trim())
      .filter(Boolean);

    if (
      options.length < 2 ||
      options.length > 25
    ) {
      return interaction.reply({
        content:
          "❌ You need between **2 and 25** options separated by commas.\n\nExample: `Yes, No, Maybe`",
        ephemeral: true
      });
    }

    session.currentQuestion.answerType =
      "selection";

    session.currentQuestion.options =
      options;

    session.questions.push(
      session.currentQuestion
    );

    session.currentQuestion = null;

    return nextStep(
      interaction,
      session
    );
  }

  /* =======================================================
     NEXT QUESTION
  ======================================================= */

  if (
    interaction.isButton() &&
    interaction.customId ===
      "appsetup:next"
  ) {
    if (
      session.questions.length <
      session.count
    ) {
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

  /* =======================================================
     CANCEL SETUP
  ======================================================= */

  if (
    interaction.isButton() &&
    interaction.customId ===
      "appsetup:cancel"
  ) {
    setupSessions.delete(
      setupKey(interaction)
    );

    return interaction.update({
      content:
        "✅ Application setup cancelled.",
      embeds: [],
      components: []
    });
  }

  /* =======================================================
     DESTINATION CHANNEL
  ======================================================= */

  if (
    interaction.isChannelSelectMenu() &&
    interaction.customId ===
      "appsetup:destination"
  ) {
    const channel =
      interaction.guild.channels.cache.get(
        interaction.values[0]
      );

    if (
      !channel ||
      !channel.isTextBased()
    ) {
      return interaction.reply({
        content:
          "❌ Please select a text channel.",
        ephemeral: true
      });
    }

    try {
      const appId =
        db.createApplication({
          guildId:
            interaction.guildId,

          name:
            session.title,

          description:
            session.description,

          destinationChannelId:
            channel.id,

          questions:
            session.questions
        });

      const panelEmbed =
        botEmbed({
          title:
            session.title,

          description:
            session.description
        });

      await interaction.channel.send({
        embeds: [panelEmbed],

        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(
                `application:start:${appId}`
              )
              .setLabel("Apply")
              .setEmoji("📝")
              .setStyle(
                ButtonStyle.Success
              )
          )
        ]
      });

      setupSessions.delete(
        setupKey(interaction)
      );

      return interaction.update({
        embeds: [
          botEmbed({
            title:
              "✅ Application Created",

            description:
              `**${session.title}** has been created.\n\nApplications will be sent to ${channel}.`
          })
        ],

        components: []
      });

    } catch (error) {
      console.error(
        "❌ Application creation error:",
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

/* =========================================================
   NEXT SETUP STEP
========================================================= */

async function nextStep(
  interaction,
  session
) {
  if (
    session.questions.length <
    session.count
  ) {
    return interaction.update({
      embeds: [
        botEmbed({
          title:
            `Question ${session.questions.length} Complete`,

          description:
            `Click **Next** to create question ${
              session.questions.length + 1
            } of ${session.count}.`
        })
      ],

      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(
              "appsetup:next"
            )
            .setLabel("Next")
            .setEmoji("➡️")
            .setStyle(
              ButtonStyle.Success
            ),

          new ButtonBuilder()
            .setCustomId(
              "appsetup:cancel"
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

  return showDestination(
    interaction,
    session
  );
}

/* =========================================================
   DESTINATION
========================================================= */

async function showDestination(
  interaction,
  session
) {
  return interaction.update({
    embeds: [
      botEmbed({
        title:
          "Application Destination",

        description:
          `You've finished all **${session.count}** questions.\n\nSelect the channel where completed applications should be sent.`
      })
    ],

    components: [
      new ActionRowBuilder().addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId(
            "appsetup:destination"
          )
          .setPlaceholder(
            "Select application channel"
          )
          .setChannelTypes(
            ChannelType.GuildText
          )
      ),

      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(
            "appsetup:cancel"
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

/* =========================================================
   START APPLICATION
========================================================= */

async function startApplication(
  interaction,
  appId
) {
  if (!interaction.inGuild()) {
    return interaction.reply({
      content:
        "❌ Applications can only be started from a server.",
      ephemeral: true
    });
  }

  const app =
    db.getApplication(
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

  const existingKey =
    dmKey(
      interaction.user.id,
      appId
    );

  if (dmSessions.has(existingKey)) {
    return interaction.reply({
      content:
        "❌ You already have an application in progress. Check your DMs.",
      ephemeral: true
    });
  }

  try {
    const dm =
      await interaction.user.createDM();

    const session = {
      appId,
      guildId:
        interaction.guildId,
      userId:
        interaction.user.id,
      index: 0,
      answers: []
    };

    dmSessions.set(
      existingKey,
      session
    );

    /*
     * IMPORTANT:
     * Send the first question in the DM.
     */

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
      "❌ Application DM error:",
      error
    );

    dmSessions.delete(existingKey);

    return interaction.reply({
      content:
        "❌ I couldn't DM you. Please enable DMs from server members.",
      ephemeral: true
    });
  }
}

/* =========================================================
   SEND QUESTION
========================================================= */

async function sendQuestion(
  dm,
  app,
  session
) {
  const question =
    app.questions[session.index];

  /* FINISHED */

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
        `${app.name} — Question ${
          session.index + 1
        }/${app.questions.length}`,

      description:
        question.question
    });

  /* =======================================================
     SELECTION QUESTION
  ======================================================= */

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
                option.slice(
                  0,
                  100
                ),

              value:
                String(index)
            })
          )
        );

    return dm.send({
      embeds: [embed],

      components: [
        new ActionRowBuilder().addComponents(
          menu
        ),

        cancelRow(app.id)
      ]
    });
  }

  /* =======================================================
     SENTENCE QUESTION
  ======================================================= */

  return dm.send({
    embeds: [embed],

    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(
            `appdm:answerbutton:${app.id}:${session.index}`
          )
          .setLabel("Answer")
          .setEmoji("✍️")
          .setStyle(
            ButtonStyle.Primary
          )
      ),

      cancelRow(app.id)
    ]
  });
}

/* =========================================================
   SELECTION ANSWER
========================================================= */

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
        "❌ This application session has expired."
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
        "❌ This application no longer exists."
    });
  }

  const question =
    app.questions[index];

  if (
    !question ||
    question.answerType !==
      "selection"
  ) {
    return interaction.reply({
      content:
        "❌ This question is no longer valid."
    });
  }

  const optionIndex =
    Number(
      interaction.values[0]
    );

  const answer =
    question.options[
      optionIndex
    ];

  if (!answer) {
    return interaction.reply({
      content:
        "❌ Invalid answer."
    });
  }

  session.answers.push({
    question:
      question.question,

    answer
  });

  session.index++;

  /*
   * IMPORTANT FIX:
   * Update the old question first.
   * Then send the next question.
   */

  await interaction.update({
    embeds: [
      botEmbed({
        title:
          "✅ Answer Saved",
        description:
          "Moving to the next question..."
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

/* =========================================================
   SENTENCE ANSWER BUTTON
========================================================= */

async function handleAnswerButton(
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

  if (
    !question ||
    question.answerType !==
      "sentence"
  ) {
    return interaction.reply({
      content:
        "❌ This question is no longer valid.",
      ephemeral: true
    });
  }

  return interaction.showModal(
    answerModal(
      appId,
      index,
      question
    )
  );
}

/* =========================================================
   SENTENCE ANSWER SUBMITTED
========================================================= */

async function handleAnswerSubmit(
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

  if (
    !question ||
    question.answerType !==
      "sentence"
  ) {
    return interaction.reply({
      content:
        "❌ This question is no longer valid.",
      ephemeral: true
    });
  }

  const answer =
    interaction.fields
      .getTextInputValue(
        "answer"
      )
      .trim();

  if (!answer) {
    return interaction.reply({
      content:
        "❌ Please enter an answer.",
      ephemeral: true
    });
  }

  session.answers.push({
    question:
      question.question,

    answer
  });

  session.index++;

  /*
   * IMPORTANT FIX:
   *
   * A modal submission has to be acknowledged.
   * After that we send the next DM message.
   */

  await interaction.reply({
    embeds: [
      botEmbed({
        title:
          "✅ Answer Saved",
        description:
          "Moving to the next question..."
      })
    ]
  });

  return sendQuestion(
    interaction.channel,
    app,
    session
  );
}

/* =========================================================
   CANCEL APPLICATION
========================================================= */

async function handleCancel(
  interaction
) {
  const appId =
    Number(
      interaction.customId.split(":")[2]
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

/* =========================================================
   FINISH APPLICATION
========================================================= */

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

  const user =
    await dm.client.users
      .fetch(session.userId)
      .catch(() => null);

  const username =
    user?.tag ||
    user?.username ||
    session.userId;

  const embed =
    new EmbedBuilder()
      .setTitle(
        `📝 ${app.name}`
      )
      .setDescription(
        `Application from ${username}`
      )
      .addFields(
        session.answers.map(
          (item, index) => ({
            name:
              `${index + 1}. ${item.question}`.slice(
                0,
                256
              ),

            value:
              String(item.answer).slice(
                0,
                1024
              )
          })
        )
      )
      .setFooter({
        text:
          "Glaze Bot Applications"
      })
      .setTimestamp();

  if (
    channel?.isTextBased()
  ) {
    await channel.send({
      embeds: [embed],

      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(
              `app:accept:${session.userId}:${app.id}`
            )
            .setLabel("Accept")
            .setEmoji("✅")
            .setStyle(
              ButtonStyle.Success
            ),

          new ButtonBuilder()
            .setCustomId(
              `app:deny:${session.userId}:${app.id}`
            )
            .setLabel("Deny")
            .setEmoji("❌")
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

/* =========================================================
   ACCEPT / DENY
========================================================= */

async function handleDecision(
  interaction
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
        "❌ You need **Manage Channels** to manage applications.",
      ephemeral: true
    });
  }

  const originalEmbed =
    interaction.message
      .embeds[0];

  const statusText =
    decision === "accept"
      ? "Accepted"
      : "Denied";

  const updatedEmbed =
    originalEmbed
      ? EmbedBuilder
          .from(originalEmbed)
          .setFooter({
            text:
              `${statusText} by ${interaction.user.tag}`
          })
      : new EmbedBuilder()
          .setTitle(
            `Application ${statusText}`
          )
          .setFooter({
            text:
              `By ${interaction.user.tag}`
          });

  await interaction.update({
    embeds: [updatedEmbed],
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
}

/* =========================================================
   MAIN HANDLER
========================================================= */

async function handle(
  interaction
) {
  /* =======================================================
     /APP SETUP
  ======================================================= */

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

  /* =======================================================
     APPLY BUTTON
  ======================================================= */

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

  /* =======================================================
     CANCEL
  ======================================================= */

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

  /* =======================================================
     SENTENCE ANSWER BUTTON
  ======================================================= */

  if (
    interaction.isButton() &&
    interaction.customId.startsWith(
      "appdm:answerbutton:"
    )
  ) {
    return handleAnswerButton(
      interaction
    );
  }

  /* =======================================================
     SENTENCE ANSWER MODAL
  ======================================================= */

  if (
    interaction.isModalSubmit() &&
    interaction.customId.startsWith(
      "appdm:answer:"
    )
  ) {
    return handleAnswerSubmit(
      interaction
    );
  }

  /* =======================================================
     SELECTION ANSWER
  ======================================================= */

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

  /* =======================================================
     APPLICATION SETUP
  ======================================================= */

  if (
    interaction.customId?.startsWith(
      "appsetup:"
    )
  ) {
    return handleSetup(
      interaction
    );
  }

  /* =======================================================
     ACCEPT / DENY
  ======================================================= */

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
    return handleDecision(
      interaction
    );
  }
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  handle,
  startSetup
};
