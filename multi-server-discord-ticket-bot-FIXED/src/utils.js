const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder
} = require("discord.js");
const { FOOTER_TEXT } = require("./constants");

function botEmbed({ title, description, color, fields } = {}) {
  const embed = new EmbedBuilder()
    .setFooter({ text: FOOTER_TEXT })
    .setTimestamp();

  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (color) embed.setColor(color);
  if (fields) embed.addFields(fields);

  return embed;
}

function styleToButtonStyle(style) {
  return [1, 2, 3, 4].includes(Number(style)) ? Number(style) : ButtonStyle.Primary;
}

function addEmoji(button, emoji) {
  if (!emoji) return button;
  try { return button.setEmoji(emoji); } catch { return button; }
}

function makeTicketButton() {
  return new ButtonBuilder()
    .setCustomId("ticket:close")
    .setLabel("Close Ticket")
    .setStyle(ButtonStyle.Danger)
    .setEmoji("🔒");
}

function makeOptionButton(option) {
  let b = new ButtonBuilder()
    .setCustomId(`ticket:open:${option.id}`)
    .setLabel(option.label.slice(0, 80))
    .setStyle(styleToButtonStyle(option.style));
  return addEmoji(b, option.emoji);
}

module.exports = { botEmbed, styleToButtonStyle, addEmoji, makeTicketButton, makeOptionButton };
