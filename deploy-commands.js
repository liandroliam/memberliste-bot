import "dotenv/config";
import { REST, Routes, SlashCommandBuilder } from "discord.js";

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;

if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) {
  throw new Error("DISCORD_TOKEN, CLIENT_ID, GUILD_ID müssen gesetzt sein.");
}

const commands = [
  new SlashCommandBuilder()
    .setName("memberliste")
    .setDescription("Erstellt/aktualisiert das Memberliste Panel in diesem Channel.")
    .toJSON(),
];

const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);
await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });

console.log("✅ Slash Command /memberliste deployed.");
