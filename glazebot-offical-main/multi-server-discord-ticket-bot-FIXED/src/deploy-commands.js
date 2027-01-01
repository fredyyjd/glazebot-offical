require("dotenv").config();

const {
  REST,
  Routes
} = require("discord.js");

const commands = require("./commands");

if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
  console.error("DISCORD_TOKEN and CLIENT_ID are required.");
  process.exit(1);
}

const rest = new REST({
  version: "10"
}).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log("Deploying global slash commands...");

    await rest.put(
      Routes.applicationCommands(
        process.env.CLIENT_ID
      ),
      {
        body: commands
      }
    );

    console.log(
      "Global commands deployed:"
    );

    for (const command of commands) {
      console.log(`/${command.name}`);
    }
  } catch (error) {
    console.error(
      "Failed to deploy commands:",
      error
    );

    process.exit(1);
  }
})();
