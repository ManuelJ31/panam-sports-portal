// Creates and maintains the portal logins: one fixed username/password per
// committee (NOC) plus administrator accounts that see every committee.
//
//   npm run users                                  create anything missing, rewrite the outputs
//   npm run users -- --add-admin <username> "<Label>" [--owner]
//   npm run users -- --reset <username>            give that user a new password
//   npm run users -- --reset-committees            new simple passwords (Name + 4 digits) for every committee
//   npm run users -- --set <username> "<password>" choose a password yourself (min. 8 characters)
//   npm run users -- --set-committee <NOC> <username> "<password>"   fixed login for a committee (min. 6 characters)
//   npm run users -- --remove <username>
//
// Everything lives in .secrets/ (ignored by git):
//   store.json       usernames, PLAIN passwords and the signing secret (the source of truth)
//   credentials.csv  what you hand to each committee / organization
//   auth.env         AUTH_SECRET and AUTH_USERS (hashes only) to paste into Vercel;
//                    copy it to .env.local to try the login locally
//
// Existing passwords never change unless you --reset or --set them.
// Committee passwords are the committee name and four random digits
// ("Grenada4827"): easy to remember and to read out, but weak (about 13 bits),
// so pair them with a login rate limit in the Vercel Firewall. Admin/owner
// passwords stay fully random, because they open every committee.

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

// Short names used in committee passwords ("Grenada4827").
const SHORT_NAMES = {
  ANT: "Antigua", BIZ: "Belize", CAY: "Cayman", DMA: "Dominica", GRN: "Grenada",
  HON: "Honduras", LCA: "StLucia", SKN: "StKitts", SUR: "Suriname", TTO: "Trinidad",
};
function committeePassword(user) {
  const name = SHORT_NAMES[user.noc] ?? user.label.replace(/[^A-Za-z]/g, "");
  return `${name}${randomInt(1000, 10000)}`;
}
const passwordFor = (user) => (user.role === "noc" ? committeePassword(user) : newPassword());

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
  // A committee that already has a login (even renamed) is not created again.
  if (
    store.users.some(
      (u) => u.username === user.username || (user.role === "noc" && u.role === "noc" && u.noc === user.noc)
    )
  ) {
    return;
  }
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
    const target = (args[++i] ?? "").toLowerCase();
    const user = store.users.find((u) => u.username === target);
    if (!user) throw new Error("Unknown username for --reset");
    user.password = passwordFor(user);
    changes.push(`new password for ${user.username}`);
  } else if (flag === "--reset-committees") {
    for (const user of store.users.filter((u) => u.role === "noc")) {
      user.password = passwordFor(user);
    }
    changes.push("new passwords for every committee");
  } else if (flag === "--set-committee") {
    // --set-committee <NOC> <username> <password>: fixed login chosen by Panam Sports.
    const nocCode = (args[++i] ?? "").toUpperCase();
    const user = store.users.find((u) => u.role === "noc" && u.noc === nocCode);
    const username = (args[++i] ?? "").toLowerCase();
    const password = args[++i] ?? "";
    if (!user) throw new Error("Unknown committee code for --set-committee");
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw new Error("Invalid username for --set-committee");
    if (store.users.some((u) => u !== user && u.username === username)) {
      throw new Error(`Username ${username} is already taken`);
    }
    if (password.length < 6 || password !== password.trim()) {
      throw new Error("The password needs at least 6 characters and no spaces at the ends");
    }
    user.username = username;
    user.password = password;
    changes.push(`login set for ${user.noc}: ${username}`);
  } else if (flag === "--set") {
    const target = (args[++i] ?? "").toLowerCase();
    const user = store.users.find((u) => u.username === target);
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
