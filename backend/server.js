import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");

const PORT = Number(process.env.PORT || 3000);
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024;
const CHUNK_BYTES = 8 * 1024 * 1024;
const UPLOAD_ROOT = process.env.UPLOAD_DIR || "/app/data/uploads";
const allowedOrigin = process.env.ALLOWED_ORIGIN || "https://summerabol.github.io";

if (!process.env.GEMINI_API_KEY) {
  console.error("Missing required GEMINI_API_KEY environment variable.");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || origin === allowedOrigin) return callback(null, true);
    return callback(new Error("Origin not allowed by CORS."));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type"],
}));
app.use(express.json({ limit: "1mb" }));

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many chat requests. Please wait a moment and try again." },
});
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many upload chunks. Please wait and try again." },
});

await mkdir(UPLOAD_ROOT, { recursive: true });

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "claudechat-gemini-backend", model: MODEL });
});

app.post("/api/chat", chatLimiter, async (req, res) => {
  try {
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message) return res.status(400).json({ error: "A non-empty message is required." });
    if (message.length > 30000) return res.status(413).json({ error: "Message is too long (30,000 characters maximum)." });

    // Retry temporary Gemini overloads and transient server errors.
    // Normal successful requests are not delayed by the retry logic.
    const retryableStatuses = new Set([429, 500, 502, 503, 504]);
    let result;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        result = await ai.models.generateContent({
          model: MODEL,
          contents: message,
          // A smaller output cap helps short answers return sooner.
          config: { maxOutputTokens: 1024 },
        });
        break;
      } catch (error) {
        const errorStatus = Number(error?.status || error?.error?.code);
        const shouldRetry = retryableStatuses.has(errorStatus) && attempt < 2;
        console.error("Gemini request attempt failed:", {
          attempt: attempt + 1,
          status: errorStatus || "unknown",
          message: error?.message || String(error),
        });
        if (!shouldRetry) throw error;
        const delayMs = 700 * (2 ** attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    const reply = result?.text || "";
    if (!reply) return res.status(502).json({ error: "Gemini returned an empty response." });

    return res.json({
      reply,
      model: MODEL,
    });
  } catch (error) {
    console.error("Gemini request failed:", error?.message || error);
    const status = Number(error?.status) >= 400 && Number(error?.status) < 600 ? Number(error.status) : 502;
    return res.status(status).json({
      error: status === 429
        ? "Gemini API rate limit or quota reached. Check your AI Studio quota."
        : "Gemini could not complete the request. Check the backend logs and Gemini API status.",
    });
  }
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: CHUNK_BYTES, files: 1 },
});

function safeId(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{8,80}$/.test(value);
}
function safeName(value) {
  const base = path.basename(String(value || "attachment")).replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 160);
  return base || "attachment";
}

app.post("/api/uploads/chunk", uploadLimiter, upload.single("chunk"), async (req, res) => {
  try {
    const { uploadId, fileName, fileSize, chunkIndex, totalChunks } = req.body || {};
    const size = Number(fileSize);
    const index = Number(chunkIndex);
    const count = Number(totalChunks);

    if (!req.file) return res.status(400).json({ error: "Missing chunk file." });
    if (!safeId(uploadId)) return res.status(400).json({ error: "Invalid upload ID." });
    if (!Number.isSafeInteger(size) || size < 1 || size > MAX_FILE_BYTES) {
      return res.status(413).json({ error: "Files must be 2 GiB or smaller." });
    }
    const expectedCount = Math.ceil(size / CHUNK_BYTES);
    if (!Number.isInteger(count) || count !== expectedCount || !Number.isInteger(index) || index < 0 || index >= count) {
      return res.status(400).json({ error: "Invalid chunk index or count." });
    }

    const dir = path.join(UPLOAD_ROOT, uploadId);
    const chunksDir = path.join(dir, "chunks");
    await mkdir(chunksDir, { recursive: true });
    const metadataPath = path.join(dir, "metadata.json");
    const metadata = {
      uploadId,
      fileName: safeName(fileName),
      fileSize: size,
      totalChunks: count,
      chunkBytes: CHUNK_BYTES,
    };

    try {
      const existing = JSON.parse(await readFile(metadataPath, "utf8"));
      if (existing.fileSize !== size || existing.totalChunks !== count || existing.fileName !== metadata.fileName) {
        return res.status(409).json({ error: "Upload metadata changed between chunks." });
      }
    } catch (error) {
      if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
      await writeFile(metadataPath, JSON.stringify(metadata), { flag: "wx" }).catch(async (writeError) => {
        if (writeError.code !== "EEXIST") throw writeError;
      });
    }

    const expectedChunkSize = index === count - 1 ? size - index * CHUNK_BYTES : CHUNK_BYTES;
    if (req.file.size !== expectedChunkSize) {
      return res.status(400).json({ error: "Chunk size does not match the expected size." });
    }

    const chunkPath = path.join(chunksDir, String(index).padStart(6, "0") + ".part");
    await writeFile(chunkPath, req.file.buffer);

    const present = await readdir(chunksDir);
    if (present.length < count) {
      return res.json({ uploadId, receivedChunks: present.length, totalChunks: count, complete: false });
    }

    const finalPath = path.join(dir, metadata.fileName);
    await writeFile(finalPath, Buffer.alloc(0));
    for (let i = 0; i < count; i++) {
      const partPath = path.join(chunksDir, String(i).padStart(6, "0") + ".part");
      await stat(partPath);
      await pipeline(createReadStream(partPath), createWriteStream(finalPath, { flags: "a" }));
    }
    const finalStat = await stat(finalPath);
    if (finalStat.size !== size) {
      await rm(finalPath, { force: true });
      return res.status(500).json({ error: "Assembled file size did not match the original." });
    }

    await rm(chunksDir, { recursive: true, force: true });
    return res.json({
      uploadId,
      name: metadata.fileName,
      size: finalStat.size,
      complete: true,
      message: "File stored on the Railway volume. Content processing is a separate step.",
    });
  } catch (error) {
    console.error("Upload failed:", error?.message || error);
    return res.status(500).json({ error: "Upload failed. Check available Railway volume storage." });
  }
});

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: "Invalid upload chunk or chunk is larger than 8 MiB." });
  }
  console.error("Request error:", error?.message || error);
  return res.status(500).json({ error: "Unexpected backend error." });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`ClaudeChat Gemini backend listening on 0.0.0.0:${PORT}`);
});
