"use strict";
// Where the shop keeps what it has read from the database for later requests (settings, translations, documents
// read by slug). Without REDIS_URL this is Next.js's own cache, unchanged: files under .next/cache plus a copy in
// memory. With REDIS_URL (redis://[user:password@]host[:port][/db], or rediss:// for TLS) those entries go to
// Redis instead, where they can be given a size limit and are shared by every process of the shop. If Redis
// cannot be reached the shop goes on with the file cache and tries Redis again a few seconds later, so a Redis
// that is down never takes the shop down with it.
//
// Entries are stored with a lifetime, the marks left by revalidateTag without one. A Redis that is given a size
// limit should therefore use the "volatile-lru" policy: it then drops old entries and never the marks.
//
// Next.js loads this file by its path (cacheHandler in next.config.js), outside the compiled code, which is why
// it is plain JavaScript without dependencies of its own.
const net = require("node:net");
const tls = require("node:tls");
const fs = require("node:fs");
const path = require("node:path");
const FileSystemCache = require("next/dist/server/lib/incremental-cache/file-system-cache").default;
const { tagsManifest, areTagsExpired } = require("next/dist/server/lib/incremental-cache/tags-manifest.external");

const REPLY_WITHIN = 400; // ms: a slower Redis counts as down
const RETRY_AFTER = 10000; // ms before a Redis that failed is tried again
const DEFAULT_LIFETIME = 24 * 60 * 60; // seconds an entry is kept when it has no revalidate time of its own
const LONGEST_LIFETIME = 7 * 24 * 60 * 60;
const LARGEST_ENTRY = 2 * 1024 * 1024; // the same limit Next.js's own cache has

/** Reads one reply from `buffer` at `at`: [value, next position], or null while the reply is still arriving. */
function readReply(buffer, at) {
  const end = buffer.indexOf("\r\n", at);
  if (end === -1) return null;
  const line = buffer.toString("utf8", at + 1, end);
  const next = end + 2;
  switch (buffer[at]) {
    case 43: // +
      return [line, next];
    case 45: // -
      return [new Error(line), next];
    case 58: // :
      return [Number(line), next];
    case 36: { // $
      const length = Number(line);
      if (length < 0) return [null, next];
      if (buffer.length < next + length + 2) return null;
      return [buffer.toString("utf8", next, next + length), next + length + 2];
    }
    case 42: { // *
      const count = Number(line);
      if (count < 0) return [null, next];
      const items = [];
      let position = next;
      for (let i = 0; i < count; i++) {
        const item = readReply(buffer, position);
        if (!item) return null;
        items.push(item[0]);
        position = item[1];
      }
      return [items, position];
    }
    default:
      throw new Error("Unexpected reply from Redis");
  }
}

function writeCommand(args) {
  let text = `*${args.length}\r\n`;
  for (const arg of args) text += `$${Buffer.byteLength(String(arg))}\r\n${arg}\r\n`;
  return text;
}

/** One connection to Redis, opened when first needed and again after a failure. */
function createRedis(address) {
  const url = new URL(address);
  let socket = null;
  let waiting = []; // the commands sent and not yet answered, oldest first
  let received = Buffer.alloc(0);
  let downUntil = 0;
  let reported = "";

  const report = (state, detail) => {
    if (reported === state) return;
    reported = state;
    if (state === "up") console.log(`Cache: using Redis at ${url.hostname}:${url.port || 6379}`);
    else console.warn(`Cache: Redis cannot be used (${detail}); using the file cache and trying again`);
  };

  const fail = (reason) => {
    const failed = waiting;
    waiting = [];
    received = Buffer.alloc(0);
    downUntil = Date.now() + RETRY_AFTER;
    if (socket) {
      socket.removeAllListeners();
      socket.on("error", () => {});
      socket.destroy();
      socket = null;
    }
    for (const command of failed) {
      clearTimeout(command.timer);
      command.reject(reason);
    }
    report("down", reason.message);
  };

  const open = () => {
    const options = { host: url.hostname, port: Number(url.port) || 6379 };
    socket = url.protocol === "rediss:" ? tls.connect({ ...options, servername: url.hostname }) : net.connect(options);
    socket.setNoDelay(true);
    socket.on("data", (chunk) => {
      received = received.length ? Buffer.concat([received, chunk]) : chunk;
      let position = 0;
      try {
        for (let reply = readReply(received, position); reply; reply = readReply(received, position)) {
          position = reply[1];
          const command = waiting.shift();
          if (!waiting.length) socket.unref();
          if (!command) continue;
          clearTimeout(command.timer);
          if (reply[0] instanceof Error) command.reject(reply[0]);
          else command.resolve(reply[0]);
        }
      } catch (error) {
        return fail(error);
      }
      received = position ? received.subarray(position) : received;
    });
    socket.on("error", (error) => fail(error));
    socket.on("close", () => fail(new Error("the connection was closed")));
    // A login or database that Redis refuses is reported once and tried again later, like any other failure
    const refused = (error) => fail(error);
    const password = decodeURIComponent(url.password);
    const username = decodeURIComponent(url.username);
    if (password) send(username ? ["AUTH", username, password] : ["AUTH", password], true).catch(refused);
    const database = url.pathname.replace("/", "");
    if (database) send(["SELECT", database], true).catch(refused);
  };

  function send(args, opening) {
    return new Promise((resolve, reject) => {
      if (!opening) {
        if (Date.now() < downUntil) return reject(new Error("Redis is down"));
        if (!socket) open();
      }
      const command = { resolve, reject };
      // When the shop itself was busy for that long (as it is while starting), the answer may have arrived and
      // only not been read yet: what has arrived is read first, and Redis counts as down only if it is still missing
      command.timer = setTimeout(() => setImmediate(() => waiting.includes(command) && fail(new Error("no answer in time"))), REPLY_WITHIN);
      waiting.push(command);
      // The connection keeps the process alive only while an answer is awaited: idle, it must not keep
      // `next build` or a script from ending
      socket.ref();
      socket.write(writeCommand(args));
    }).then((reply) => {
      if (!opening) report("up");
      return reply;
    });
  }

  return { send: (args) => send(args, false) };
}

let redis; // undefined until first asked for, null when REDIS_URL is not set
let prefix = "";
// Marks that could not be written while Redis was down; written first thing when it answers again, so entries
// that were revalidated in the meantime are not served from it
const unsentMarks = new Map();

function useRedis(serverDistDir) {
  if (redis !== undefined) return redis;
  const address = process.env.REDIS_URL;
  if (!address) return (redis = null);
  try {
    // Entries of another build of the shop are left alone and age out
    let build = "dev";
    try {
      build = fs.readFileSync(path.join(serverDistDir, "..", "BUILD_ID"), "utf8").trim() || build;
    } catch {}
    prefix = `amerta:${build}:`;
    redis = createRedis(address);
  } catch (error) {
    console.warn(`Cache: REDIS_URL cannot be read (${error.message}); using the file cache`);
    redis = null;
  }
  return redis;
}

async function sendMarks(client) {
  if (!unsentMarks.size) return;
  const marks = [...unsentMarks];
  await client.send(["MSET", ...marks.flatMap(([tag, mark]) => [`${prefix}tag:${tag}`, JSON.stringify(mark)])]);
  for (const [tag, mark] of marks) if (unsentMarks.get(tag) === mark) unsentMarks.delete(tag);
}

class AmertaCache extends FileSystemCache {
  async get(key, ctx) {
    const client = useRedis(this.serverDistDir);
    if (!client || ctx.kind !== "FETCH") return super.get(key, ctx);
    const tags = [...(ctx.tags || []), ...(ctx.softTags || [])];
    let stored;
    let marks;
    try {
      await sendMarks(client);
      [stored, ...marks] = await client.send(["MGET", prefix + key, ...tags.map((tag) => `${prefix}tag:${tag}`)]);
    } catch {
      return super.get(key, ctx);
    }
    // What another process of the shop has revalidated counts here too
    marks.forEach((text, index) => {
      if (!text) return;
      try {
        const theirs = JSON.parse(text);
        const ours = tagsManifest.get(tags[index]) || {};
        const mark = { ...ours };
        for (const field of ["stale", "expired"]) {
          if (typeof theirs[field] === "number" && !(ours[field] >= theirs[field])) mark[field] = theirs[field];
        }
        tagsManifest.set(tags[index], mark);
      } catch {}
    });
    if (!stored) return null;
    let entry;
    try {
      entry = JSON.parse(stored);
    } catch {
      return null;
    }
    if (!entry || !entry.value || entry.value.kind !== "FETCH" || typeof entry.lastModified !== "number") return null;
    if (tags.some((tag) => this.revalidatedTags.includes(tag))) return null;
    if (areTagsExpired(tags, entry.lastModified)) return null;
    return entry;
  }

  async set(key, data, ctx) {
    const client = useRedis(this.serverDistDir);
    if (!client || !ctx.fetchCache || !data || data.kind !== "FETCH") return super.set(key, data, ctx);
    const text = JSON.stringify({ lastModified: Date.now(), value: data });
    if (text.length > LARGEST_ENTRY) return;
    const wanted = typeof data.revalidate === "number" && data.revalidate > 0 ? data.revalidate * 2 : DEFAULT_LIFETIME;
    const lifetime = Math.min(Math.max(Math.ceil(wanted), 60), LONGEST_LIFETIME);
    try {
      await sendMarks(client);
      await client.send(["SET", prefix + key, text, "EX", lifetime]);
    } catch {
      return super.set(key, data, ctx);
    }
  }

  async revalidateTag(tags, durations) {
    await super.revalidateTag(tags, durations);
    const client = useRedis(this.serverDistDir);
    if (!client) return;
    for (const tag of typeof tags === "string" ? [tags] : tags) {
      const mark = tagsManifest.get(tag);
      if (mark) unsentMarks.set(tag, mark);
    }
    try {
      await sendMarks(client);
    } catch {}
  }
}

module.exports = AmertaCache;
