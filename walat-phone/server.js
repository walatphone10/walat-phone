// server.js — سێرڤەرێ وەلات فون (بێ پاکێجێن دەرەکی، تنێ Node.js 18+)
const http = require("http"), fs = require("fs"), path = require("path"), zlib = require("zlib"), crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const PUBLISH_KEY = process.env.PUBLISH_KEY || "";             // پاسوۆردێ بلاوکرنێ (پێدڤییە)
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const PUB_FILE = path.join(DATA_DIR, "pub.json");
const MAX_BODY = 60 * 1024 * 1024;                              // 60MB
const TEMPLATE = path.join(__dirname, "public", "customer.html");
const OWNER_FILE = path.join(__dirname, "owner", "وەلات_فون.html");

if (!PUBLISH_KEY) { console.error("❌ PUBLISH_KEY نەهاتییە دانان. نموونە: PUBLISH_KEY=پاسوۆردێ-تە node server.js"); process.exit(1); }
fs.mkdirSync(DATA_DIR, { recursive: true });

const EMPTY = { v: 1, config: { name: "وەلات فون" }, catalog: [], publishedAt: null };
function readPub() { try { return JSON.parse(fs.readFileSync(PUB_FILE, "utf8")); } catch { return EMPTY; } }
function writePub(obj) { // نڤیسینا ئەتۆمیک: پێشی فایلەکێ کاتی پاشی ناڤ گوهۆڕین
  const tmp = PUB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj)); fs.renameSync(tmp, PUB_FILE);
}
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

function customerPage() {
  const pub = readPub();
  const json = JSON.stringify({ v: 1, config: pub.config || {}, catalog: pub.catalog || [] }).replace(/</g, "\\u003c");
  const html = fs.readFileSync(TEMPLATE, "utf8");
  return html.replace(/<script type="application\/json" id="pubdata">[\s\S]*?<\/script>/,
    () => '<script type="application/json" id="pubdata">' + json + "</script>");
}
function send(req, res, code, type, body, extra = {}) {
  const h = { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra };
  if (/gzip/.test(req.headers["accept-encoding"] || "") && body.length > 1024) { body = zlib.gzipSync(body); h["Content-Encoding"] = "gzip"; }
  res.writeHead(code, h); res.end(body);
}
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, X-Publish-Key", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };

http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }

  if (req.method === "GET" && (url === "/" || url === "/index.html")) return send(req, res, 200, "text/html; charset=utf-8", customerPage());
  if (req.method === "GET" && url === "/healthz") return send(req, res, 200, "text/plain", "ok");
  if (req.method === "GET" && url === "/api/pub") { const p = readPub(); return send(req, res, 200, "application/json", JSON.stringify(p), CORS); }
  // بەرنامێ خودان بو دابەزاندنێ (بێ داتا؛ تنێ ب پاسوۆردی)
  if (req.method === "GET" && url === "/owner-app") {
    const k = new URL(req.url, "http://x").searchParams.get("key") || "";
    if (!safeEq(k, PUBLISH_KEY)) return send(req, res, 401, "text/plain", "unauthorized");
    return send(req, res, 200, "text/html; charset=utf-8", fs.readFileSync(OWNER_FILE), { "Content-Disposition": "attachment; filename=walat_phone.html" });
  }

  if (req.method === "POST" && url === "/api/publish") {
    if (!safeEq(req.headers["x-publish-key"] || "", PUBLISH_KEY)) return send(req, res, 401, "application/json", '{"error":"unauthorized"}', CORS);
    const chunks = []; let size = 0, dead = false;
    req.on("data", c => { size += c.length; if (size > MAX_BODY) { dead = true; send(req, res, 413, "application/json", '{"error":"too_large"}', { ...CORS, Connection: "close" }); req.destroy(); } else chunks.push(c); });
    req.on("end", () => {
      if (dead) return;
      try {
        const b = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!b || typeof b.config !== "object" || !Array.isArray(b.catalog)) throw new Error("bad shape");
        // تنێ ئەو تشتێن بۆ کڕیاری دڤێن دهێنە پاشەکەفتکرن (حساباتێن فرۆشتنێ چ نایێنە ناردن)
        const clean = { v: 1, config: b.config, catalog: b.catalog, publishedAt: new Date().toISOString() };
        writePub(clean);
        console.log(new Date().toISOString(), "published:", clean.catalog.length, "items");
        send(req, res, 200, "application/json", JSON.stringify({ ok: true, items: clean.catalog.length, publishedAt: clean.publishedAt }), CORS);
      } catch (e) { send(req, res, 400, "application/json", '{"error":"bad_request"}', CORS); }
    });
    return;
  }
  send(req, res, 404, "text/plain; charset=utf-8", "نەهاتە دیتن");
}).listen(PORT, () => console.log("✔ وەلات فون ل سەر پۆرتێ " + PORT + " کار دکەت  →  http://localhost:" + PORT));
