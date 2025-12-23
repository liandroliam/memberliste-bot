import "dotenv/config";
import {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  EmbedBuilder,
  StringSelectMenuBuilder,
  MessageFlags,
  Events,
} from "discord.js";

import {
  initDb,
  upsertActId,
  deleteActId,
  getEntry,
  setRole,
  listActIds,
  countActIds,
  getRosterMessage,
  setRosterMessage,
} from "./db.js";

process.on("unhandledRejection", console.error);
process.on("uncaughtException", console.error);

const client = new Client({ 
	intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
	});

function roleEmoji(role) {
  if (role === "Leader") return "👑";
  if (role === "Taktiker") return "🎯";
  return "👤";
}

function buildMainButtons() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("act_add")
      .setLabel("ID hinzufügen/bearbeiten")
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId("act_role")
      .setLabel("Rolle ändern")
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId("act_delete")
      .setLabel("ID entfernen")
      .setStyle(ButtonStyle.Danger)
  );
}

function buildRoleSelect() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("role_select")
      .setPlaceholder("Wähle deine Rolle…")
      .addOptions(
        { label: "Leader", value: "Leader" },
        { label: "Taktiker", value: "Taktiker" },
        { label: "Member", value: "Member" }
      )
  );
}

/**
 * Discord Embed description limit ~4096 Zeichen.
 */
function truncateToEmbedLimit(text, limit = 3900) {
  if (text.length <= limit) return text;
  return text.slice(0, limit) + "\n\n… (Liste zu lang, bitte Admin um Ausbau)";
}

async function buildEmbed(guild) {
  const total = await countActIds(guild.id);
  const rows = await listActIds(guild.id);

  let description = "Noch keine Einträge.\n\nKlicke unten auf **ID hinzufügen/bearbeiten**.";
  if (rows.length) {
    description = rows
      .map((r, i) => {
        const nr = i + 1;
        return (
          `**${nr}. <@${r.user_id}>**  ${roleEmoji(r.role)} *${r.role}*\n` +
          `└ \`${r.act_id}\``
        );
      })
      .join("\n\n");
  }

  description = truncateToEmbedLimit(description);

  const embed = new EmbedBuilder()
    .setTitle("📋 Memberliste – Activision IDs")
    .setDescription(description)
    .setFooter({ text: `Einträge: ${total}` });

  return embed;
}

async function upsertPanel(guild, channel) {
  const embed = await buildEmbed(guild);
  const components = [buildMainButtons()];

  const ref = await getRosterMessage(guild.id);

  if (!ref) {
    const msg = await channel.send({ embeds: [embed], components });
    await setRosterMessage(guild.id, channel.id, msg.id);
    return;
  }

  try {
    const ch = await client.channels.fetch(ref.channel_id);
    const msg = await ch.messages.fetch(ref.message_id);
    await msg.edit({ embeds: [embed], components });
  } catch {
    const msg = await channel.send({ embeds: [embed], components });
    await setRosterMessage(guild.id, channel.id, msg.id);
  }
}

client.once(Events.ClientReady, async () => {
  await initDb();
  console.log(`✅ Memberliste online als ${client.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  // /memberliste
  if (interaction.isChatInputCommand() && interaction.commandName === "memberliste") {
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await upsertPanel(interaction.guild, interaction.channel);
      return interaction.editReply("✅ Panel erstellt/aktualisiert.");
    } catch (err) {
      console.error(err);
      return interaction.editReply(
        "❌ Fehler. Prüfe ob ich im Channel Rechte habe (Kanal ansehen, Nachrichten senden, Embed Links)."
      );
    }
  }
  
client.on(Events.GuildMemberRemove, async (member) => {
	try {
		// Eintrag aus DB löschen
		const existed = await deleteActId(member.guild.id, member.user.id);
		if (!existed) return;
		
		// Panel neu rendern
		const ref = await getRosterMessage(member.guild.id);
		if (!ref) return;
		
		const ch = await client.channels.fetch(ref.channel_id).catch(() => null);
		if (!ch || !ch.isTextBased()) return;
		
		await upsertPanel(member.guild, ch);
	} catch (err) {
		console.error("GuildMemberRemove handler error:", err);
	}
});

  // Button: Add/Edit -> Modal
  if (interaction.isButton() && interaction.customId === "act_add") {
    const modal = new ModalBuilder()
      .setCustomId("act_modal")
      .setTitle("Activision ID eintragen");

    const input = new TextInputBuilder()
      .setCustomId("act_input")
      .setLabel("Deine Activision ID (z.B. pa1x#1234567)")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(40);

    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
  }

  // Button: Role -> Select (ephemeral)
  if (interaction.isButton() && interaction.customId === "act_role") {
    return interaction.reply({
      content: "Wähle deine Rolle aus:",
      components: [buildRoleSelect()],
      flags: MessageFlags.Ephemeral,
    });
  }

  // Button: Delete
  if (interaction.isButton() && interaction.customId === "act_delete") {
    const existed = await deleteActId(interaction.guildId, interaction.user.id);

    await interaction.reply({
      content: existed ? "🗑️ Dein Eintrag wurde entfernt." : "ℹ️ Du hattest keinen Eintrag.",
      flags: MessageFlags.Ephemeral,
    });

    await upsertPanel(interaction.guild, interaction.channel);
    return;
  }

  // Select Menu: Role chosen
  if (interaction.isStringSelectMenu() && interaction.customId === "role_select") {
    const role = interaction.values[0];

    const entry = await getEntry(interaction.guildId, interaction.user.id);
    if (!entry) {
      return interaction.reply({
        content: "❌ Bitte zuerst deine ID über **ID hinzufügen/bearbeiten** speichern, dann kannst du die Rolle setzen.",
        flags: MessageFlags.Ephemeral,
      });
    }

    const ok = await setRole(interaction.guildId, interaction.user.id, role);

    await interaction.reply({
      content: ok ? `✅ Rolle gesetzt: **${roleEmoji(role)} ${role}**` : "❌ Konnte Rolle nicht setzen.",
      flags: MessageFlags.Ephemeral,
    });

    await upsertPanel(interaction.guild, interaction.channel);
    return;
  }

  // Modal Submit: Save ID
  if (interaction.isModalSubmit() && interaction.customId === "act_modal") {
    const actId = interaction.fields.getTextInputValue("act_input").trim();

    if (actId.length < 3) {
      return interaction.reply({
        content: "❌ Bitte eine gültige ID eingeben.",
        flags: MessageFlags.Ephemeral,
      });
    }

    await upsertActId(interaction.guildId, interaction.user.id, actId);

    await interaction.reply({
      content: `✅ Gespeichert: \`${actId}\``,
      flags: MessageFlags.Ephemeral,
    });

    await upsertPanel(interaction.guild, interaction.channel);
    return;
  }
});

client.login(process.env.DISCORD_TOKEN);
