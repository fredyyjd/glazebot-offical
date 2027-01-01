const {
  ChannelType,
  EmbedBuilder
} = require("discord.js");

const db = require("./db");

/* =========================================================
   PERMISSION SNAPSHOT
========================================================= */

function cleanPermissionOverwrites(channel) {
  return channel.permissionOverwrites.cache.map(
    overwrite => ({
      id: overwrite.id,
      type: overwrite.type,
      allow: overwrite.allow.bitfield.toString(),
      deny: overwrite.deny.bitfield.toString()
    })
  );
}

/* =========================================================
   CREATE BACKUP
========================================================= */

async function collectBackup(guild) {

  await guild.roles.fetch();
  await guild.channels.fetch();

  await guild.emojis
    .fetch()
    .catch(() => {});

  const roles =
    [...guild.roles.cache.values()]
      .filter(role =>
        role.id !== guild.id
      )
      .sort(
        (a, b) =>
          a.position - b.position
      )
      .map(role => ({
        id: role.id,
        name: role.name,
        color: role.color,
        hoist: role.hoist,
        position: role.position,
        permissions:
          role.permissions.bitfield.toString(),
        mentionable:
          role.mentionable
      }));

  const channels =
    [...guild.channels.cache.values()]
      .filter(channel =>
        !channel.isThread()
      )
      .sort(
        (a, b) =>
          a.rawPosition -
          b.rawPosition
      )
      .map(channel => ({
        id: channel.id,
        name: channel.name,
        type: channel.type,

        parentId:
          channel.parentId,

        position:
          channel.rawPosition,

        topic:
          "topic" in channel
            ? channel.topic
            : null,

        nsfw:
          "nsfw" in channel
            ? channel.nsfw
            : false,

        rateLimitPerUser:
          "rateLimitPerUser" in channel
            ? channel.rateLimitPerUser
            : 0,

        bitrate:
          "bitrate" in channel
            ? channel.bitrate
            : null,

        userLimit:
          "userLimit" in channel
            ? channel.userLimit
            : null,

        permissionOverwrites:
          cleanPermissionOverwrites(
            channel
          )
      }));

  const emojis =
    [...guild.emojis.cache.values()]
      .map(emoji => ({
        id: emoji.id,
        name: emoji.name,
        url: emoji.url,
        animated: emoji.animated
      }));

  return {

    version: 2,

    createdAt:
      Date.now(),

    guild: {

      name:
        guild.name,

      verificationLevel:
        guild.verificationLevel,

      defaultMessageNotifications:
        guild.defaultMessageNotifications,

      explicitContentFilter:
        guild.explicitContentFilter
    },

    roles,

    channels,

    emojis
  };
}

/* =========================================================
   CHANNEL OPTIONS
========================================================= */

function channelOptionsFromSnapshot(
  snapshot,
  parentId,
  permissionOverwrites
) {

  const options = {

    name:
      snapshot.name,

    type:
      snapshot.type,

    permissionOverwrites
  };

  if (parentId) {

    options.parent =
      parentId;
  }

  /* TEXT */

  if (
    snapshot.type ===
      ChannelType.GuildText ||

    snapshot.type ===
      ChannelType.GuildAnnouncement ||

    snapshot.type ===
      ChannelType.GuildForum ||

    snapshot.type ===
      ChannelType.GuildMedia
  ) {

    if (snapshot.topic) {

      options.topic =
        snapshot.topic;
    }

    options.nsfw =
      !!snapshot.nsfw;

    if (
      Number.isInteger(
        snapshot.rateLimitPerUser
      )
    ) {

      options.rateLimitPerUser =
        snapshot.rateLimitPerUser;
    }
  }

  /* VOICE */

  if (
    snapshot.type ===
      ChannelType.GuildVoice ||

    snapshot.type ===
      ChannelType.GuildStageVoice
  ) {

    if (snapshot.bitrate) {

      options.bitrate =
        snapshot.bitrate;
    }

    if (snapshot.userLimit) {

      options.userLimit =
        snapshot.userLimit;
    }
  }

  return options;
}

/* =========================================================
   RESTORE SERVER SETTINGS
========================================================= */

async function restoreGuildSettings(
  guild,
  backup
) {

  if (!backup.data.guild) {
    return;
  }

  const saved =
    backup.data.guild;

  try {

    await guild.edit({

      name:
        saved.name,

      verificationLevel:
        saved.verificationLevel,

      defaultMessageNotifications:
        saved.defaultMessageNotifications,

      explicitContentFilter:
        saved.explicitContentFilter

    });

    console.log(
      `✅ Restored server settings for ${guild.name}`
    );

  } catch (error) {

    console.error(
      "❌ Failed to restore server settings:",
      error
    );
  }
}

/* =========================================================
   RESTORE BACKUP
========================================================= */

async function restoreBackup(
  guild,
  backup
) {

  await guild.roles.fetch();
  await guild.channels.fetch();

  await guild.emojis
    .fetch()
    .catch(() => {});

  const savedRoles =
    backup.data.roles || [];

  const savedChannels =
    backup.data.channels || [];

  const savedEmojis =
    backup.data.emojis || [];

  /* =======================================================
     SERVER SETTINGS
  ======================================================= */

  await restoreGuildSettings(
    guild,
    backup
  );

  /* =======================================================
     ROLE MAP
  ======================================================= */

  const roleMap =
    new Map();

  /*
   * @everyone always maps to
   * the guild ID.
   */

  roleMap.set(
    guild.id,
    guild.id
  );

  /* =======================================================
     DELETE EXTRA ROLES
  ======================================================= */

  let deletedRoles = 0;

  const savedRoleIds =
    new Set(
      savedRoles.map(
        role => role.id
      )
    );

  const rolesToDelete =
    [...guild.roles.cache.values()]
      .filter(role => {

        /* Never delete @everyone */

        if (
          role.id === guild.id
        ) {
          return false;
        }

        /* Never delete managed roles */

        if (
          role.managed
        ) {
          return false;
        }

        /*
         * If the role's original ID
         * isn't in the backup, it is
         * an extra role.
         */

        return !savedRoleIds.has(
          role.id
        );
      });

  for (
    const role of
    rolesToDelete
  ) {

    try {

      await role.delete(
        `Glaze backup restore #${backup.id} - role not present in backup`
      );

      deletedRoles++;

      console.log(
        `🗑️ Deleted extra role: ${role.name}`
      );

    } catch (error) {

      console.error(
        `❌ Failed to delete role ${role.name}:`,
        error
      );
    }
  }

  /* Refresh roles */

  await guild.roles.fetch();

  /* =======================================================
     RESTORE ROLES
  ======================================================= */

  for (
    const savedRole of
    savedRoles
  ) {

    /*
     * Try original ID first.
     */

    let role =
      guild.roles.cache.get(
        savedRole.id
      );

    /*
     * If the original role no longer
     * exists, try matching by name.
     */

    if (!role) {

      role =
        guild.roles.cache.find(
          r =>
            !r.managed &&
            r.name ===
              savedRole.name
        );
    }

    /*
     * Create missing role.
     */

    if (!role) {

      try {

        role =
          await guild.roles.create({

            name:
              savedRole.name,

            color:
              savedRole.color,

            hoist:
              savedRole.hoist,

            permissions:
              BigInt(
                savedRole.permissions
              ),

            mentionable:
              savedRole.mentionable,

            reason:
              `Glaze backup restore #${backup.id}`
          });

        console.log(
          `✅ Created role: ${savedRole.name}`
        );

      } catch (error) {

        console.error(
          `❌ Failed to create role ${savedRole.name}:`,
          error
        );

        continue;
      }
    }

    /*
     * Map original role ID to
     * current role ID.
     */

    roleMap.set(
      savedRole.id,
      role.id
    );

    /*
     * Restore permissions.
     */

    await role
      .setPermissions(
        BigInt(
          savedRole.permissions
        )
      )
      .catch(error => {

        console.error(
          `Failed to restore permissions for ${role.name}:`,
          error
        );

      });

    /*
     * Restore role settings.
     */

    await role
      .edit({

        name:
          savedRole.name,

        color:
          savedRole.color,

        hoist:
          savedRole.hoist,

        mentionable:
          savedRole.mentionable

      })
      .catch(error => {

        console.error(
          `Failed to edit role ${role.name}:`,
          error
        );

      });
  }

  /* =======================================================
     ROLE POSITIONS
  ======================================================= */

  const sortedRoles =
    [...savedRoles]
      .sort(
        (a, b) =>
          a.position -
          b.position
      );

  for (
    const savedRole of
    sortedRoles
  ) {

    const mapped =
      roleMap.get(
        savedRole.id
      );

    if (!mapped) {
      continue;
    }

    const role =
      guild.roles.cache.get(
        mapped
      );

    if (!role) {
      continue;
    }

    /*
     * Discord will not allow the bot
     * to move roles above its highest role.
     */

    if (
      savedRole.position <= 0
    ) {
      continue;
    }

    try {

      await role.setPosition({
        position:
          savedRole.position
      });

    } catch (error) {

      console.error(
        `Failed to restore role position for ${role.name}:`,
        error
      );
    }
  }

  /* =======================================================
     CHANNEL MAP
  ======================================================= */

  const channelMap =
    new Map();

  /*
   * First match channels by
   * original Discord ID.
   */

  for (
    const savedChannel of
    savedChannels
  ) {

    const current =
      guild.channels.cache.get(
        savedChannel.id
      );

    if (current) {

      channelMap.set(
        savedChannel.id,
        current.id
      );
    }
  }

  /*
   * Then match by name + type.
   *
   * This helps when a channel was
   * deleted and recreated manually.
   */

  const alreadyMatched =
    new Set(
      channelMap.values()
    );

  for (
    const savedChannel of
    savedChannels
  ) {

    if (
      channelMap.has(
        savedChannel.id
      )
    ) {
      continue;
    }

    const current =
      guild.channels.cache.find(
        channel =>

          !alreadyMatched.has(
            channel.id
          ) &&

          channel.name ===
            savedChannel.name &&

          channel.type ===
            savedChannel.type &&

          !channel.isThread()
      );

    if (current) {

      channelMap.set(
        savedChannel.id,
        current.id
      );

      alreadyMatched.add(
        current.id
      );
    }
  }

  /* =======================================================
     DELETE EXTRA CHANNELS
  ======================================================= */

  let deletedChannels = 0;

  const savedChannelIds =
    new Set(
      savedChannels.map(
        channel =>
          channel.id
      )
    );

  const channelsToDelete =
    [...guild.channels.cache.values()]
      .filter(channel => {

        /*
         * Don't deal with threads.
         */

        if (
          channel.isThread()
        ) {
          return false;
        }

        /*
         * Keep channels that belong
         * to the backup.
         */

        if (
          savedChannelIds.has(
            channel.id
          )
        ) {
          return false;
        }

        /*
         * Keep channels that were
         * matched by name/type.
         */

        if (
          alreadyMatched.has(
            channel.id
          )
        ) {
          return false;
        }

        return true;
      });

  for (
    const channel of
    channelsToDelete
  ) {

    try {

      await channel.delete(
        `Glaze backup restore #${backup.id} - channel not present in backup`
      );

      deletedChannels++;

      console.log(
        `🗑️ Deleted extra channel: ${channel.name}`
      );

    } catch (error) {

      console.error(
        `❌ Failed to delete channel ${channel.name}:`,
        error
      );
    }
  }

  /* Refresh */

  await guild.channels.fetch();

  /* =======================================================
     CREATE CATEGORIES
  ======================================================= */

  const categories =
    savedChannels.filter(
      channel =>
        channel.type ===
        ChannelType.GuildCategory
    );

  for (
    const savedCategory of
    categories
  ) {

    let category =
      channelMap.has(
        savedCategory.id
      )
        ? guild.channels.cache.get(
            channelMap.get(
              savedCategory.id
            )
          )
        : null;

    /*
     * If it doesn't exist,
     * create it.
     */

    if (!category) {

      const overwrites =
        (
          savedCategory
            .permissionOverwrites ||
          []
        ).map(o => ({

          id:
            roleMap.get(o.id) ||
            o.id,

          type:
            o.type,

          allow:
            BigInt(o.allow),

          deny:
            BigInt(o.deny)

        }));

      try {

        category =
          await guild.channels.create({

            name:
              savedCategory.name,

            type:
              ChannelType.GuildCategory,

            permissionOverwrites:
              overwrites,

            reason:
              `Glaze backup restore #${backup.id}`
          });

        channelMap.set(
          savedCategory.id,
          category.id
        );

        alreadyMatched.add(
          category.id
        );

      } catch (error) {

        console.error(
          `❌ Failed to restore category ${savedCategory.name}:`,
          error
        );

        continue;
      }
    }

    /*
     * Restore category name.
     */

    await category
      .setName(
        savedCategory.name
      )
      .catch(() => {});

    /*
     * Restore permissions.
     */

    if (
      savedCategory.permissionOverwrites
    ) {

      const overwrites =
        savedCategory
          .permissionOverwrites
          .map(o => ({

            id:
              roleMap.get(o.id) ||
              o.id,

            type:
              o.type,

            allow:
              BigInt(o.allow),

            deny:
              BigInt(o.deny)

          }));

      await category
        .permissionOverwrites
        .set(
          overwrites
        )
        .catch(() => {});
    }
  }

  /* =======================================================
     CREATE NORMAL CHANNELS
  ======================================================= */

  const normalChannels =
    savedChannels.filter(
      channel =>
        channel.type !==
        ChannelType.GuildCategory
    );

  for (
    const savedChannel of
    normalChannels
  ) {

    let channel =
      channelMap.has(
        savedChannel.id
      )
        ? guild.channels.cache.get(
            channelMap.get(
              savedChannel.id
            )
          )
        : null;

    /*
     * Determine parent.
     */

    const parent =
      savedChannel.parentId
        ? channelMap.get(
            savedChannel.parentId
          ) || null
        : null;

    /*
     * Build permissions.
     */

    const overwrites =
      (
        savedChannel
          .permissionOverwrites ||
        []
      ).map(o => ({

        id:
          roleMap.get(o.id) ||
          o.id,

        type:
          o.type,

        allow:
          BigInt(o.allow),

        deny:
          BigInt(o.deny)

      }));

    /*
     * Create missing channel.
     */

    if (!channel) {

      try {

        channel =
          await guild.channels.create(
            channelOptionsFromSnapshot(
              savedChannel,
              parent,
              overwrites
            )
          );

        channelMap.set(
          savedChannel.id,
          channel.id
        );

        alreadyMatched.add(
          channel.id
        );

        console.log(
          `✅ Created channel: ${savedChannel.name}`
        );

      } catch (error) {

        console.error(
          `❌ Failed to restore channel ${savedChannel.name}:`,
          error
        );

        continue;
      }
    }

    /* =====================================================
       RESTORE CHANNEL NAME
    ===================================================== */

    await channel
      .setName(
        savedChannel.name
      )
      .catch(() => {});

    /* =====================================================
       RESTORE PARENT
    ===================================================== */

    if (
      parent &&
      channel.parentId !== parent
    ) {

      await channel
        .setParent(
          parent,
          {
            lockPermissions:
              false
          }
        )
        .catch(() => {});
    }

    /* =====================================================
       RESTORE TOPIC
    ===================================================== */

    if (
      "topic" in channel &&
      (
        savedChannel.type ===
          ChannelType.GuildText ||

        savedChannel.type ===
          ChannelType.GuildAnnouncement ||

        savedChannel.type ===
          ChannelType.GuildForum ||

        savedChannel.type ===
          ChannelType.GuildMedia
      )
    ) {

      await channel
        .setTopic(
          savedChannel.topic || null
        )
        .catch(() => {});
    }

    /* =====================================================
       RESTORE NSFW
    ===================================================== */

    if (
      "nsfw" in channel
    ) {

      await channel
        .setNSFW(
          !!savedChannel.nsfw
        )
        .catch(() => {});
    }

    /* =====================================================
       RESTORE SLOWMODE
    ===================================================== */

    if (
      "rateLimitPerUser" in channel &&
      Number.isInteger(
        savedChannel.rateLimitPerUser
      )
    ) {

      await channel
        .setRateLimitPerUser(
          savedChannel.rateLimitPerUser
        )
        .catch(() => {});
    }

    /* =====================================================
       RESTORE VOICE SETTINGS
    ===================================================== */

    if (
      (
        savedChannel.type ===
          ChannelType.GuildVoice ||

        savedChannel.type ===
          ChannelType.GuildStageVoice
      )
    ) {

      if (
        savedChannel.bitrate
      ) {

        await channel
          .setBitrate(
            savedChannel.bitrate
          )
          .catch(() => {});
      }

      if (
        Number.isInteger(
          savedChannel.userLimit
        )
      ) {

        await channel
          .setUserLimit(
            savedChannel.userLimit
          )
          .catch(() => {});
      }
    }

    /* =====================================================
       RESTORE PERMISSIONS
    ===================================================== */

    if (
      savedChannel.permissionOverwrites
    ) {

      await channel
        .permissionOverwrites
        .set(
          overwrites
        )
        .catch(error => {

          console.error(
            `Failed to restore permissions for ${channel.name}:`,
            error
          );

        });
    }
  }

  /* =======================================================
     RESTORE CHANNEL POSITIONS
  ======================================================= */

  const sortedChannels =
    [...savedChannels]
      .sort(
        (a, b) =>
          a.position -
          b.position
      );

  for (
    const savedChannel of
    sortedChannels
  ) {

    const mappedId =
      channelMap.get(
        savedChannel.id
      );

    if (!mappedId) {
      continue;
    }

    const channel =
      guild.channels.cache.get(
        mappedId
      );

    if (!channel) {
      continue;
    }

    if (
      !Number.isInteger(
        savedChannel.position
      )
    ) {
      continue;
    }

    await channel
      .setPosition({
        position:
          savedChannel.position
      })
      .catch(() => {});
  }

  /* =======================================================
     DELETE EXTRA EMOJIS
  ======================================================= */

  let deletedEmojis = 0;

  const savedEmojiIds =
    new Set(
      savedEmojis.map(
        emoji =>
          emoji.id
      )
    );

  const currentEmojis =
    [...guild.emojis.cache.values()];

  for (
    const emoji of
    currentEmojis
  ) {

    if (
      savedEmojiIds.has(
        emoji.id
      )
    ) {
      continue;
    }

    try {

      await emoji.delete(
        `Glaze backup restore #${backup.id} - emoji not present in backup`
      );

      deletedEmojis++;

      console.log(
        `🗑️ Deleted extra emoji: ${emoji.name}`
      );

    } catch (error) {

      console.error(
        `❌ Failed to delete emoji ${emoji.name}:`,
        error
      );
    }
  }

  /* =======================================================
     RESTORE EMOJIS
  ======================================================= */

  let restoredEmojis = 0;

  await guild.emojis
    .fetch()
    .catch(() => {});

  for (
    const savedEmoji of
    savedEmojis
  ) {

    /*
     * If an emoji with the same
     * original ID still exists,
     * keep it.
     */

    let emoji =
      guild.emojis.cache.get(
        savedEmoji.id
      );

    /*
     * Otherwise look for one with
     * the same name.
     */

    if (!emoji) {

      emoji =
        guild.emojis.cache.find(
          e =>
            e.name ===
            savedEmoji.name
        );
    }

    /*
     * If it exists, we don't need
     * to recreate it.
     */

    if (emoji) {
      continue;
    }

    /*
     * Create emoji from backup URL.
     */

    try {

      await guild.emojis.create({

        attachment:
          savedEmoji.url,

        name:
          savedEmoji.name,

        reason:
          `Glaze backup restore #${backup.id}`
      });

      restoredEmojis++;

      console.log(
        `✅ Restored emoji: ${savedEmoji.name}`
      );

    } catch (error) {

      console.error(
        `❌ Failed to restore emoji ${savedEmoji.name}:`,
        error
      );
    }
  }

  /* =======================================================
     FINAL RESULT
  ======================================================= */

  return {

    roles:
      roleMap.size - 1,

    deletedRoles,

    channels:
      channelMap.size,

    deletedChannels,

    deletedEmojis,

    restoredEmojis
  };
}

/* =========================================================
   COMMAND HANDLER
========================================================= */

async function handle(
  interaction
) {

  const subcommand =
    interaction.options.getSubcommand();

  const guild =
    interaction.guild;

  /* =======================================================
     CREATE
  ======================================================= */

  if (
    subcommand ===
    "create"
  ) {

    await interaction.deferReply({
      ephemeral: true
    });

    try {

      const snapshot =
        await collectBackup(
          guild
        );

      const count =
        db.countBackups(
          guild.id
        ) + 1;

      const name =
        `${guild.name} Backup ${count}`
          .slice(
            0,
            100
          );

      const id =
        db.createBackup(
          guild.id,
          name,
          snapshot
        );

      return interaction.editReply({

        embeds: [

          new EmbedBuilder()

            .setTitle(
              "💾 Backup Created"
            )

            .setDescription(
              `Backup **#${id}** was saved successfully.\n\n` +

              `📁 ${snapshot.channels.length} channels\n` +

              `👥 ${snapshot.roles.length} roles\n` +

              `😀 ${snapshot.emojis.length} emojis`
            )

            .setTimestamp()
        ]
      });

    } catch (error) {

      console.error(
        "❌ Backup creation error:",
        error
      );

      return interaction.editReply({

        content:
          `❌ Backup failed: ${error.message}`
      });
    }
  }

  /* =======================================================
     LIST
  ======================================================= */

  if (
    subcommand ===
    "list"
  ) {

    const list =
      db.listBackups(
        guild.id
      );

    if (!list.length) {

      return interaction.reply({

        content:
          "💾 You don't have any backups yet. Use `/backup create`.",

        ephemeral: true
      });
    }

    const text =
      list
        .slice(
          0,
          15
        )
        .map(
          backup =>
            `**#${backup.id}** — ${backup.name}\n` +

            `<t:${Math.floor(
              backup.created_at /
              1000
            )}:R>`
        )
        .join(
          "\n\n"
        );

    return interaction.reply({

      embeds: [

        new EmbedBuilder()

          .setTitle(
            "💾 Your Backups"
          )

          .setDescription(
            text
          )

          .setFooter({
            text:
              `${list.length} backup(s)`
          })
      ],

      ephemeral: true
    });
  }

  /* =======================================================
     DELETE BACKUP
  ======================================================= */

  if (
    subcommand ===
    "delete"
  ) {

    const id =
      interaction.options.getInteger(
        "id",
        true
      );

    const result =
      db.deleteBackup(
        id,
        guild.id
      );

    if (!result.changes) {

      return interaction.reply({

        content:
          "❌ That backup doesn't exist in this server.",

        ephemeral: true
      });
    }

    return interaction.reply({

      content:
        `🗑️ Backup **#${id}** deleted.`,

      ephemeral: true
    });
  }

  /* =======================================================
     RESTORE
  ======================================================= */

  if (
    subcommand ===
    "restore"
  ) {

    const id =
      interaction.options.getInteger(
        "id",
        true
      );

    const backup =
      db.getBackup(
        id,
        guild.id
      );

    if (!backup) {

      return interaction.reply({

        content:
          "❌ That backup doesn't exist in this server.",

        ephemeral: true
      });
    }

    await interaction.deferReply({
      ephemeral: true
    });

    try {

      const result =
        await restoreBackup(
          guild,
          backup
        );

      return interaction.editReply({

        embeds: [

          new EmbedBuilder()

            .setTitle(
              "✅ Server Fully Restored"
            )

            .setDescription(

              `Backup **#${id}** has been restored.\n\n` +

              `🏠 **Server name:** restored\n` +

              `👥 **Roles restored/checked:** ${result.roles}\n` +

              `🗑️ **Extra roles deleted:** ${result.deletedRoles}\n\n` +

              `📁 **Channels restored/checked:** ${result.channels}\n` +

              `🗑️ **Extra channels deleted:** ${result.deletedChannels}\n\n` +

              `😀 **Emojis restored:** ${result.restoredEmojis}\n` +

              `🗑️ **Extra emojis deleted:** ${result.deletedEmojis}\n\n` +

              `⚠️ Discord does not allow bots to restore deleted Discord IDs or control managed roles.`
            )

            .setTimestamp()
        ]
      });

    } catch (error) {

      console.error(
        "❌ Backup restore error:",
        error
      );

      return interaction.editReply({

        content:
          `❌ Restore failed: ${error.message}`
      });
    }
  }
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {

  handle,

  collectBackup,

  restoreBackup

};
