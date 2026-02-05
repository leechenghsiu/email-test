import { createServer } from "node:http";
import { readFileSync } from "node:fs";

// 載入 .env
try {
  const env = readFileSync(".env", "utf-8");
  for (const line of env.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    process.env[key] ??= value;
  }
} catch {
  // .env 不存在時使用現有環境變數
}

const ZEABUR_API_KEY = process.env.ZEABUR_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM || "hello@yourdomain.com";
const PORT = Number(process.env.PORT) || 3000;

if (!ZEABUR_API_KEY) {
  console.error("錯誤：請設定 ZEABUR_API_KEY 環境變數");
  process.exit(1);
}

async function sendEmail({ to, subject, html, text }) {
  const response = await fetch("https://api.zeabur.com/api/v1/zsend/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ZEABUR_API_KEY}`,
    },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Zeabur API 錯誤 (${response.status}): ${error}`);
  }

  return response.json();
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString()));
      } catch {
        reject(new Error("無效的 JSON"));
      }
    });
    req.on("error", reject);
  });
}

function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

const server = createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/send") {
    try {
      const body = await readBody(req);

      if (!body.to || !body.subject) {
        return json(res, 400, { error: "缺少必要欄位：to, subject" });
      }
      if (!body.html && !body.text) {
        return json(res, 400, { error: "html 或 text 至少需提供一個" });
      }

      const result = await sendEmail(body);
      json(res, 200, { success: true, data: result });
    } catch (err) {
      json(res, 500, { error: err.message });
    }
  } else {
    json(res, 404, { error: "Not found" });
  }
});

server.listen(PORT, () => {
  console.log(`寄信服務已啟動：http://localhost:${PORT}`);
  console.log(`POST /send 來發送郵件`);
});
