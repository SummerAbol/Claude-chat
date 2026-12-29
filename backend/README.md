# ClaudeChat multi-provider backend

Node.js backend for the ClaudeChat static frontend.

## Providers

The chat endpoint routes to the provider selected in the frontend:

- **Google Gemini** — native Google GenAI API.
- **Anthropic Claude** — Anthropic Messages API.
- **OpenAI** — OpenAI Chat Completions API.
- **DeepSeek** — DeepSeek Chat Completions API.
- **Meta Model API** — Meta's OpenAI-compatible Chat Completions API.
- **Custom OpenAI-compatible API** — compatible services such as OpenRouter, Together AI, Groq, or other providers that expose `/chat/completions`.

The model field accepts the exact model ID from the selected provider. This is intentionally not restricted to a hard-coded list, so newly released model IDs and versioned IDs can be entered without changing the frontend. A provider only works when its API key is configured in Railway and the account has access to the requested model. Claude uses Anthropic's native streaming format; OpenAI, DeepSeek, Meta, and Custom use OpenAI-compatible streaming.

## Railway variables

At minimum, keep the existing `GEMINI_API_KEY` configured for Gemini. Add only the provider credentials you intend to use:

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Google AI Studio key |
| `GEMINI_MODEL` | Optional default Gemini model ID |
| `ANTHROPIC_API_KEY` | Anthropic Claude key |
| `ANTHROPIC_MODEL` | Optional default Claude model ID |
| `OPENAI_API_KEY` | OpenAI key |
| `OPENAI_MODEL` | Optional default OpenAI model ID |
| `DEEPSEEK_API_KEY` | DeepSeek key |
| `DEEPSEEK_MODEL` | Optional default DeepSeek model ID |
| `META_API_KEY` | Meta Model API key |
| `META_MODEL` | Optional default Meta model ID |
| `CUSTOM_API_KEY` | Key for an OpenAI-compatible provider |
| `CUSTOM_API_BASE_URL` | Base URL ending at the API root, e.g. `https://openrouter.ai/api/v1` |
| `CUSTOM_MODEL` | Optional default custom model ID |
| `ALLOWED_ORIGIN` | Allowed browser origin; defaults to `https://summerabol.github.io` |
| `UPLOAD_DIR` | Upload path; defaults to `/app/data/uploads` |

Never put API keys in frontend code, GitHub Pages, or messages. Add them only in Railway's Variables panel. Provider usage may incur separate charges and rate limits.

## Model compatibility notes

- Model IDs are provider-specific. For example, an OpenAI model ID cannot normally be sent to Anthropic's API.
- The exact model must be enabled for the API key and account. The frontend lets the user enter current or future IDs, but cannot make an unavailable or retired model available.
- Custom providers must support the OpenAI Chat Completions request/stream format at `/chat/completions`.
- The effort selector is currently a UI preference and is not translated into provider-specific reasoning settings.
- Gemini receives supported PDF and image inputs natively. Claude and OpenAI-compatible providers receive supported image inputs. Extracted text/code and supported office/archive text are shared across providers. PDFs and other non-image binary inputs are not yet forwarded to non-Gemini providers.

## Routes

- `GET /health`: health check, including which provider keys are configured.
- `POST /api/chat`: accepts a message, selected provider, model ID, recent history, and uploaded-file references; streams generated text.
- `POST /api/uploads/chunk`: accepts multipart fields `chunk`, `uploadId`, `fileName`, `fileSize`, `chunkIndex`, `totalChunks`. Chunks are 8 MiB; maximum file size is 2 GiB.

## Upload and file limitations

1. Attach a Railway Volume to this service at `/app/data`. The upload directory must be on that volume.
2. A volume must have enough capacity for uploaded files plus headroom. Verify your plan's volume capacity before enabling large uploads.
3. The chat route extracts common text/code formats, DOCX, XLSX/XLS, PPTX, and ODT. It detects ZIP-based files by their contents and inspects up to 100 archive entries, with limits of 1 MiB per entry and 5 MiB total extracted content. Extracted text is capped at 120,000 characters per file; content inspection is limited to 25 MiB per file.
4. Unknown binary formats, legacy DOC/PPT files, and non-ZIP archives may be stored without being interpreted. APK builds and arbitrary format conversion are not automatically provided.
5. Uploads are not automatically deleted. Monitor persistent volume storage.

## Local development

```sh
npm install
cp .env.example .env
# Add provider API keys locally only.
npm start
```
