import { combineAbortSignals } from "../abort-signal";
import { ResumeImportError } from "../resume-import-schema";
import { POLISH_PROMPT } from "./ai-prompts";
import { asRecord, createTextStream } from "./ai-provider";
import { readLimitedJson } from "./ai-request";
import { readUpstreamError, upstreamErrorResponse } from "./upstream-error";

export const DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com/v1";
export const DEFAULT_DEEPSEEK_MODEL = "deepseek-chat";

export function getServerDeepSeekConfig() {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim() || "";
  const baseUrl =
    process.env.DEEPSEEK_BASE_URL?.trim().replace(/\/+$/, "") ||
    DEFAULT_DEEPSEEK_BASE_URL;
  const model = process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_DEEPSEEK_MODEL;
  return { apiKey, baseUrl, model };
}

export function handleDeepSeekPolishStatus(): Response {
  const { apiKey, model } = getServerDeepSeekConfig();
  return Response.json(
    {
      provider: "deepseek",
      model,
      serverKeyConfigured: Boolean(apiKey),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function handleDeepSeekPolishRequest(
  request: Request,
  fetcher: typeof fetch = fetch
): Promise<Response> {
  try {
    const body = asRecord(await readLimitedJson(request));
    const content = typeof body.content === "string" ? body.content : "";
    if (!content.trim()) {
      throw new ResumeImportError("invalidRequest");
    }

    const { apiKey: serverKey, baseUrl, model } = getServerDeepSeekConfig();
    const clientKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    const apiKey = clientKey || serverKey;
    if (!apiKey) {
      return Response.json(
        {
          code: "missingApiKey",
          error: {
            code: "missingApiKey",
            message: "DeepSeek API key is required",
          },
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const custom =
      typeof body.customInstructions === "string"
        ? body.customInstructions.trim()
        : "";
    const system =
      POLISH_PROMPT + (custom ? `\n\n用户额外要求：\n${custom}` : "");

    const abort = new AbortController();
    const signal = combineAbortSignals([
      request.signal,
      abort.signal,
      AbortSignal.timeout(120_000),
    ]);

    const response = await fetcher(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: true,
        messages: [
          { role: "system", content: system },
          { role: "user", content },
        ],
      }),
      signal,
      redirect: "manual",
    });

    if (!response.ok) {
      const upstream = await readUpstreamError(response, [apiKey]);
      const code =
        response.status === 401 || response.status === 403
          ? "invalidApiKey"
          : response.status === 429
            ? "rateLimited"
            : "upstreamError";
      throw new ResumeImportError(code, response.status >= 400 && response.status < 500 ? response.status : 502, upstream);
    }

    if (!response.body) {
      throw new ResumeImportError("emptyOutput", 502);
    }

    return new Response(createTextStream(response.body, "chat-completions", abort), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    if (error instanceof ResumeImportError && error.upstream) {
      return upstreamErrorResponse(error);
    }
    const known = error instanceof ResumeImportError;
    const timeout =
      error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
    const code = known ? error.code : timeout ? "timeout" : "networkError";
    return Response.json(
      { code, error: { code, message: `AI request failed (${code})` } },
      {
        status: known ? error.status : timeout ? 504 : 502,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
