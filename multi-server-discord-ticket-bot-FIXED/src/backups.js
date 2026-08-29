const {
  ChannelType,
  EmbedBuilder
} = require("discord.js");

const db = require("./db");

/* =========================
   PERMISSION SNAPSHOT
========================= */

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

/* =========================
   CREATE BACKUP
========================= */

async function collectBackup(guild) {

  await guild.roles.fetch();
  await guild.channels.fetch();

  await guild.emojis
    .fetch()
    .catch(() => {});

  const roles =
    [...guild.roles.cache.values()]
      .filter(
        role =>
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
      .filter(
        channel =>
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
    version: 1,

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

/* =========================
   CHANNEL OPTIONS
========================= */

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

/* =========================
   RESTORE BACKUP
========================= */

async function restoreBackup(
  guild,
  backup
) {

  const roleMap =
    new Map();

  roleMap.set(
    guild.id,
    guild.id
  );

  await guild.roles.fetch();
  await guild.channels.fetch();

  const savedChannels =
    backup.data.channels || [];

  /* =========================
     ROLES
  ========================= */

  for (
    const savedRole of
    backup.data.roles || []
  ) {

    let role =
      guild.roles.cache.find(
        r =>
          r.id ===
          savedRole.id
      );

    if (!role) {

      role =
        guild.roles.cache.find(
          r =>
            r.name ===
            savedRole.name
        );
    }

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

      } catch (error) {

        console.error(
          `❌ Failed to restore role ${savedRole.name}:`,
          error
        );

        continue;
      }
    }

    roleMap.set(
      savedRole.id,
      role.id
    );

    await role
      .setPermissions(
        BigInt(
          savedRole.permissions
        )
      )
      .catch(() => {});

    await role
      .edit({
        color:
          savedRole.color,

        hoist:
          savedRole.hoist,

        mentionable:
          savedRole.mentionable
      })
      .catch(() => {});
  }

  /* =========================
     ROLE POSITIONS
  ========================= */

  for (
    const savedRole of
    backup.data.roles || []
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

    if (
      role &&
      savedRole.position > 0
    ) {

      await role
        .setPosition({
          position:
            savedRole.position
        })
        .catch(() => {});
    }
  }

  /* =========================
     CHANNEL RESTORE MATCHING
  ========================= */

  const channelMap =
    new Map();

  const matchedCurrentChannels =
    new Set();

  /*
   * First match channels by their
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

      matchedCurrentChannels.add(
        current.id
      );
    }
  }

  /*
   * Second match channels by
   * name + type.
   *
   * This is useful because when a
   * channel was deleted and Discord
   * gives the restored channel a new ID,
   * we don't want to duplicate it if
   * an equivalent channel already exists.
   */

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
          !matchedCurrentChannels.has(
            channel.id
          ) &&
          channel.name ===
            savedChannel.name &&
          channel.type ===
            savedChannel.type
      );

    if (current) {

      channelMap.set(
        savedChannel.id,
        current.id
      );

      matchedCurrentChannels.add(
        current.id
      );
    }
  }

  /* =========================
     DELETE EXTRA CHANNELS
  ========================= */

  /*
   * IMPORTANT:
   *
   * Any channel that was NOT part
   * of the backup is deleted.
   *
   * This makes restore behave like
   * a true server restore.
   */

  const channelsToDelete =
    [...guild.channels.cache.values()]
      .filter(channel => {

        // Never attempt to delete threads here.
        if (channel.isThread()) {
          return false;
        }

        // If it was matched to a backup
        // channel, keep it.
        if (
          matchedCurrentChannels.has(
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

      console.log(
        `🗑️ Deleted channel ${channel.name} during backup restore.`
      );

    } catch (error) {

      console.error(
        `❌ Failed to delete extra channel ${channel.name}:`,
        error
      );
    }
  }

  /*
   * Refresh channel cache after
   * deleting extras.
   */

  await guild.channels.fetch();

  /* =========================
     CREATE CATEGORIES
  ========================= */

  for (
    const savedCategory of
    savedChannels.filter(
      channel =>
        channel.type ===
        ChannelType.GuildCategory
    )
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

      } catch (error) {

        console.error(
          `❌ Failed to restore category ${savedCategory.name}:`,
          error
        );

        continue;
      }

      channelMap.set(
        savedCategory.id,
        category.id
      );

      matchedCurrentChannels.add(
        category.id
      );
    }
  }

  /* =========================
     CREATE NORMAL CHANNELS
  ========================= */

  for (
    const savedChannel of
    savedChannels
  ) {

    if (
      savedChannel.type ===
      ChannelType.GuildCategory
    ) {
      continue;
    }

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

    if (!channel) {

      const parent =
        savedChannel.parentId
          ? channelMap.get(
              savedChannel.parentId
            ) || null
          : null;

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

      try {

        channel =
          await guild.channels.create(
            {
              ...channelOptionsFromSnapshot(
                savedChannel,
                parent,
                overwrites
              ),

              reason:
                `Glaze backup restore #${backup.id}`
            }
          );

      } catch (error) {

        console.error(
          `❌ Failed to restore channel ${savedChannel.name}:`,
          error
        );

        continue;
      }

      channelMap.set(
        savedChannel.id,
        channel.id
      );

      matchedCurrentChannels.add(
        channel.id
      );
    }
  }

  /* =========================
     RE-PARENT + PERMISSIONS
  ========================= */

  for (
    const savedChannel of
    savedChannels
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

    const parent =
      savedChannel.parentId
        ? channelMap.get(
            savedChannel.parentId
          )
        : null;

    if (
      channel.type !==
        ChannelType.GuildCategory &&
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

    if (
      savedChannel.permissionOverwrites
    ) {

      const overwrites =
        savedChannel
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

      await channel
        .permissionOverwrites
        .set(
          overwrites
        )
        .catch(() => {});
    }

    /*
     * Restore channel position.
     */

    if (
      Number.isInteger(
        savedChannel.position
      )
    ) {

      await channel
        .setPosition({
          position:
            savedChannel.position
        })
        .catch(() => {});
    }
  }

  return {
    roles:
      roleMap.size - 1,

    channels:
      channelMap.size,

    deletedChannels:
      channelsToDelete.length
  };
}

/* =========================
   COMMAND HANDLER
========================= */

async function handle(
  interaction
) {

  const subcommand =
    interaction.options.getSubcommand();

  const guild =
    interaction.guild;

  /* =========================
     CREATE
  ========================= */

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

  /* =========================
     LIST
  ========================= */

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

  /* =========================
     DELETE BACKUP
  ========================= */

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

  /* =========================
     RESTORE
  ========================= */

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
              "✅ Backup Restored"
            )

            .setDescription(
              `Backup **#${id}** was restored.\n\n` +
              `👥 Roles checked: ${result.roles}\n` +
              `📁 Channels restored: ${result.channels}\n` +
              `🗑️ Extra channels deleted: ${result.deletedChannels}\n\n` +
              `The server's channels now match the backup as closely as Discord permissions allow.`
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

/* =========================
   EXPORTS
========================= */

module.exports = {
  handle,
  collectBackup,
  restoreBackup
};
