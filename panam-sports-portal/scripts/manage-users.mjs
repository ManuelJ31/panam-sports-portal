// Creates and maintains the portal logins: one fixed username/password per
// committee (NOC) plus administrator accounts that see every committee.
//
//   npm run users                                  create anything missing, rewrite the outputs
//   npm run users -- --add-admin <username> "<Label>" [--owner]
//   npm run users -- --reset <username>            give that user a new password
//   npm run users -- --reset-committees            new easy-to-remember passwords for every committee
//   npm run users -- --set <username> "<password>" choose a password yourself (min. 8 characters)
//   npm run users -- --remove <username>
//
// Everything lives in .secrets/ (ignored by git):
//   store.json       usernames, PLAIN passwords and the signing secret (the source of truth)
//   credentials.csv  what you hand to each committee / organization
//   auth.env         AUTH_SECRET and AUTH_USERS (hashes only) to paste into Vercel;
//                    copy it to .env.local to try the login locally
//
// Existing passwords never change unless you --reset or --set them.
// Committee passwords are three words and a number ("river-coral-tiger-47"):
// easy to remember and to read out (about 29 bits). Admin/owner passwords stay
// fully random, because they open every committee.

import { randomBytes, randomInt, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(rootDir, ".secrets");
const storePath = path.join(dir, "store.json");

const DEFAULT_ADMINS = [
  { username: "owner", label: "Program Owner", role: "owner" },
  { username: "panamsports", label: "Panam Sports", role: "admin" },
  { username: "solidaridad", label: "Olympic Solidarity", role: "admin" },
];

// No 0/O/1/l/I so passwords can be read aloud or typed from a printout.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
function newPassword() {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}

const WORDS = [...new Set(`acorn amber anchor apple arrow aspen autumn badge bamboo beach berry birch bison
blossom breeze bridge brook cabin cactus camel candle canoe canyon carbon cedar cherry cliff cloud clover
cobalt comet coral cotton crane creek crystal daisy dawn delta desert dolphin dragon dune eagle ember falcon
feather fern field flame forest fox garden ginger glacier gold granite grove harbor hawk hazel heron hill
honey island ivory jaguar jasmine jungle kayak kite lagoon lake lantern laurel lemon lilac lily lotus maple
marble meadow mango mirror moon moss mountain nectar north oasis ocean olive orange orchid otter palm panda
pearl pebble pepper pine planet plum pond poppy prairie quartz rabbit rain raven reef ribbon river robin
rocket rose sage sailor sand shadow shell silver sky sparrow spring star stone storm summer sunset swan tango
thunder tiger timber topaz tulip tundra turtle valley velvet violet walnut wave willow winter wolf zebra
apricot basil beacon blaze boulder bronze canal castle cheetah cinnamon citrus copper cypress dahlia ebony
fjord galaxy garnet harvest iris jade juniper koala lava lynx magnet nutmeg opal peach pilot quill radar
saffron`.split(/\s+/))];

function memorablePassword() {
  const word = () => WORDS[randomInt(WORDS.length)];
  return `${word()}-${word()}-${word()}-${randomInt(10, 100)}`;
}
const passwordFor = (user) => (user.role === "noc" ? memorablePassword() : newPassword());

function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(password, salt, 32).toString("hex")}`;
}

function csvCell(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

const store = existsSync(storePath)
  ? JSON.parse(readFileSync(storePath, "utf8"))
  : { secret: randomBytes(32).toString("hex"), users: [] };

const args = process.argv.slice(2);
const changes = [];

function ensure(user) {
  if (store.users.some((u) => u.username === user.username)) return;
  store.users.push({ ...user, password: passwordFor(user) });
  changes.push(`created ${user.username}`);
}

// Committee logins come from the NOC list in the data.
const data = JSON.parse(readFileSync(path.join(rootDir, "data/reports.json"), "utf8"));
for (const noc of [...data.nocs].sort((a, b) => a.name.localeCompare(b.name))) {
  ensure({ username: noc.code.toLowerCase(), label: noc.name, role: "noc", noc: noc.code });
}
for (const admin of DEFAULT_ADMINS) ensure(admin);

for (let i = 0; i < args.length; i++) {
  const flag = args[i];
  if (flag === "--add-admin") {
    const username = (args[++i] ?? "").toLowerCase();
    const label = args[++i];
    if (!/^[a-z0-9._-]{3,32}$/.test(username) || !label) {
      throw new Error('Usage: --add-admin <username> "<Label>" [--owner]');
    }
    const owner = args[i + 1] === "--owner" && ++i;
    ensure({ username, label, role: owner ? "owner" : "admin" });
  } else if (flag === "--reset") {
    const user = store.users.find((u) => u.username === (args[++i] ?? "").toLowerCase());
    if (!user) throw new Error("Unknown username for --reset");
    user.password = passwordFor(user);
    changes.push(`new password for ${user.username}`);
  } else if (flag === "--reset-committees") {
    for (const user of store.users.filter((u) => u.role === "noc")) {
      user.password = passwordFor(user);
    }
    changes.push("new passwords for every committee");
  } else if (flag === "--set") {
    const user = store.users.find((u) => u.username === (args[++i] ?? "").toLowerCase());
    const password = args[++i] ?? "";
    if (!user) throw new Error("Unknown username for --set");
    if (password.length < 8 || password !== password.trim()) {
      throw new Error("The password needs at least 8 characters and no spaces at the ends");
    }
    user.password = password;
    changes.push(`password set for ${user.username}`);
  } else if (flag === "--remove") {
    const username = (args[++i] ?? "").toLowerCase();
    const before = store.users.length;
    store.users = store.users.filter((u) => u.username !== username);
    if (store.users.length === before) throw new Error("Unknown username for --remove");
    changes.push(`removed ${username}`);
  } else {
    throw new Error(`Unknown option ${flag}`);
  }
}

mkdirSync(dir, { recursive: true });
writeFileSync(storePath, JSON.stringify(store, null, 2) + "\n", "utf8");

// credentials.csv: admins first, then committees. BOM so Excel reads accents.
const access = (u) => (u.role === "noc" ? `Committee ${u.noc} only` : "All committees");
const ordered = [...store.users].sort(
  (a, b) => (a.role === "noc") - (b.role === "noc") || a.label.localeCompare(b.label)
);
const csv = [
  ["Username", "Password", "Name", "Access"].map(csvCell).join(","),
  ...ordered.map((u) => [u.username, u.password, u.label, access(u)].map(csvCell).join(",")),
].join("\r\n");
writeFileSync(path.join(dir, "credentials.csv"), "﻿" + csv + "\r\n", "utf8");

// auth.env: hashes only, base64 so it pastes cleanly anywhere.
const records = store.users.map((u) => ({
  username: u.username,
  label: u.label,
  role: u.role,
  ...(u.noc ? { noc: u.noc } : {}),
  hash: hashPassword(u.password),
}));
const authUsers = Buffer.from(JSON.stringify(records), "utf8").toString("base64");
writeFileSync(
  path.join(dir, "auth.env"),
  `AUTH_SECRET=${store.secret}\nAUTH_USERS=${authUsers}\n`,
  "utf8"
);

console.log(changes.length ? changes.map((c) => `  ${c}`).join("\n") : "  nothing to change");
console.log(`\n${store.users.length} users (${store.users.filter((u) => u.role === "noc").length} committees)`);
console.log(`Passwords:  ${path.join(dir, "credentials.csv")}`);
console.log(`Vercel env: ${path.join(dir, "auth.env")}`);
