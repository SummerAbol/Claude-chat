# ClaudeChat Gemini backend

Node.js backend for the ClaudeChat static frontend.

## Required Railway variables

- `GEMINI_API_KEY`: Gemini API key from Google AI Studio.
- `GEMINI_MODEL`: model ID; defaults to `gemini-3.8-flash`. Change only to a model enabled for your API key.
- `ALLOWED_ORIGIN`: browser origin allowed by CORS; defaults to `https://summerabol.github.io`.
- `UPLOAD_DIR`: persistent upload path; defaults to `/app/data/uploads`.

Railway injects `PORT`; the server binds to `0.0.0.0`.

## Routes

- `GET /health`: health check.
- `POST /api/chat`: accepts JSON `{ "message": "..." }`; returns `{ "reply": "...", "model": "..." }`.
- `POST /api/uploads/chunk`: accepts multipart fields `chunk`, `uploadId`, `fileName`, `fileSize`, `chunkIndex`, `totalChunks`. Chunks are 8 MiB; maximum file size is 2 GiB.

## Important limitations before launch

1. Attach a Railway Volume to this service at `/app/data`. The upload directory must be on that volume.
2. A volume must have at least 2 GiB plus headroom for one 2 GiB file. Verify your plan's available volume capacity before enabling large uploads.
3. The chat route extracts and reads common text/code formats (TXT, Markdown, CSV, JSON, YAML, XML, HTML, CSS, JavaScript/TypeScript, Python, Java/Kotlin, C/C++, Rust, Go, SQL, TOML and logs), Word DOCX, Excel XLSX/XLS, PowerPoint PPTX, and OpenDocument ODT files. Extracted text is capped at 120,000 characters per file; document extraction is limited to 25 MiB per file.
4. PDF and PNG/JPEG/WebP/GIF attachments are sent to Gemini as inline data only when each file is at most 15 MiB and the combined inline data is at most 20 MiB.
5. Unsupported binary formats, legacy DOC/PPT files, ZIP/project archives, and larger documents/images can still be uploaded and stored, but are not interpreted by the AI. ZIP/project extraction, APK builds, and arbitrary format conversion are not implemented.
6. The current frontend only offers Gemini because the backend is configured for Gemini; other provider/model choices are not wired up.
7. Uploads are not automatically deleted. Configure a persistent Railway Volume at /app/data and monitor its storage use.
4. The existing static frontend calls same-origin `/api/chat` and `/api/uploads/chunk`. It must be updated to use the Railway domain before the GitHub Pages site can reach this separate service.
5. CORS is not authentication. Before making this public, add user authentication and per-user quotas to protect your Gemini quota. IP rate limiting alone is not sufficient.
6. The frontend's provider/model/effort selectors are not yet honored. This first backend uses the server-side `GEMINI_MODEL` setting.

## Local development

```sh
npm install
cp .env.example .env
# Fill GEMINI_API_KEY in .env locally only.
npm start
```
