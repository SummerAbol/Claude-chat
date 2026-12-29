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
3. The upload route assembles and stores files only. **It does not yet extract file contents or send attachments to Gemini.** The chat route currently sends text prompts only.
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
