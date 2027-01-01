const {
  EmbedBuilder
} = require("discord.js");

const {
  FOOTER_TEXT
} = require("./constants");

async function handle(
  interaction
) {

  if (
    !interaction.isChatInputCommand() ||
    interaction.commandName !== "embed"
  ) {

    return false;

  }

  const message =
    interaction.options.getString(
      "message"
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

      content:
        message

    });

    await interaction.reply({

      content:
        "✅ Message sent.",

      ephemeral: true

    });

    return true;

  }

  /* =========================
     EMBED
  ========================= */

  const messageEmbed =
    new EmbedBuilder()
      .setDescription(
        message
      )
      .setFooter({

        text:
          FOOTER_TEXT

      })
      .setTimestamp();

  if (title) {

    messageEmbed.setTitle(
      title
    );

  }

  await interaction.channel.send({

    embeds: [
      messageEmbed
    ]

  });

  await interaction.reply({

    content:
      "✅ Embed sent.",

    ephemeral: true

  });

  return true;

}

module.exports = {

  handle

};
