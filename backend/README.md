# ClaudeChat Gemini backend

Node.js backend for the ClaudeChat static frontend.

## Required Railway variables

- `GEMINI_API_KEY`: Gemini API key from Google AI Studio.
- `GEMINI_MODEL`: model ID; defaults to `gemini-helium`.
- `ALLOWED_ORIGIN`: browser origin allowed by CORS; defaults to `https://summerabol.github.io`.
- `UPLOAD_DIR`: persistent upload path; defaults to `/app/data/uploads`.

Railway injects `PORT`; the server binds to `0.0.0.0`.

## Routes

- `GET /health`: health check.
- `POST /api/chat`: accepts JSON `{ "message": "...", "previousInteractionId": "optional" }`; returns `{ "reply": "...", "interactionId": "...", "model": "..." }`.
- `POST /api/uploads/chunk`: accepts multipart fields `chunk`, `uploadId`, `fileName`, `fileSize`, `chunkIndex`, `totalChunks`. Chunks are 8 MiB; maximum file size is 2 GiB.

## Important deployment notes

1. Attach a Railway Volume to this service at `/app/data`. The upload directory must be on that volume.
2. A volume must have at least 2 GiB plus headroom for one 2 GiB file. Railway Free/Trial default volume capacity is 0.5 GB, so that plan cannot store a 2 GiB attachment. Check current plan and resize/capacity before enabling large uploads.
3. This first backend version stores uploaded files; it does not yet extract every file format or send file contents to Gemini. A separate processing step is needed for PDF, office documents, images, and very large text files.
4. The chat endpoint has IP rate limiting and CORS restrictions, but CORS is not authentication. Before making the API public, add user authentication and per-user quotas to prevent unauthorized usage of your Gemini quota.
5. The current static frontend still calls same-origin `/api/chat` and `/api/uploads/chunk`. It must be updated to use the Railway domain, pass `previousInteractionId` for multi-turn continuity, and handle backend responses before the website can use this service.

## Local development

```sh
npm install
cp .env.example .env
# Fill GEMINI_API_KEY in .env locally only.
npm start
```
