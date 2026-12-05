import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_DEEPSEEK_BASE_URL,
  DEFAULT_DEEPSEEK_MODEL,
  handleDeepSeekPolishRequest,
  handleDeepSeekPolishStatus,
} from "../src/lib/server/deepseek-polish";
import { migrateDeepSeekSettings } from "../src/store/useAIConfigStore";

test("polish status reports DeepSeek config without leaking API key", () => {
  const prevKey = process.env.DEEPSEEK_API_KEY;
  try {
    process.env.DEEPSEEK_API_KEY = "sk-server-secret";
    const res = handleDeepSeekPolishStatus();
    assert.equal(res.status, 200);
    return res.json().then((body) => {
      assert.equal(body.provider, "deepseek");
      assert.equal(body.model, DEFAULT_DEEPSEEK_MODEL);
      assert.equal(body.serverKeyConfigured, true);
      assert.equal(JSON.stringify(body).includes("sk-server-secret"), false);
    });
  } finally {
    if (prevKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prevKey;
  }
});

test("polish returns 400 invalidRequest when content is empty", async () => {
  const req = new Request("http://localhost/api/polish", {
    method: "POST",
    body: JSON.stringify({ content: "   ", apiKey: "sk-test" }),
  });
  const res = await handleDeepSeekPolishRequest(req);
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.code, "invalidRequest");
});

test("polish returns 400 missingApiKey when neither client nor server provides a key", async () => {
  const prevKey = process.env.DEEPSEEK_API_KEY;
  try {
    delete process.env.DEEPSEEK_API_KEY;
    const req = new Request("http://localhost/api/polish", {
      method: "POST",
      body: JSON.stringify({ content: "负责后端接口开发" }),
    });
    const res = await handleDeepSeekPolishRequest(req);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.code, "missingApiKey");
  } finally {
    if (prevKey !== undefined) process.env.DEEPSEEK_API_KEY = prevKey;
  }
});

test("polish streams text from DeepSeek chat completions and ignores reasoning_content", async () => {
  const req = new Request("http://localhost/api/polish", {
    method: "POST",
    body: JSON.stringify({
      content: "- 负责订单服务接口开发",
      customInstructions: "突出高并发稳定性",
      apiKey: "sk-client-123",
    }),
  });

  const res = await handleDeepSeekPolishRequest(req, (async (url, options) => {
    assert.equal(String(url), `${DEFAULT_DEEPSEEK_BASE_URL}/chat/completions`);
    assert.equal(options?.redirect, "manual");
    const headers = options?.headers as Record<string, string>;
    assert.equal(headers.Authorization, "Bearer sk-client-123");
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, DEFAULT_DEEPSEEK_MODEL);
    assert.equal(body.stream, true);
    assert.ok(body.messages[0].content.includes("突出高并发稳定性"));
    assert.equal(body.messages[1].content, "- 负责订单服务接口开发");

    return new Response(
      'data: {"choices":[{"delta":{"reasoning_content":"internal thought","content":"- 主导"}}]}\n\n' +
        'data: {"choices":[{"delta":{"content":"高并发订单服务开发"}}]}\n\n' +
        "data: [DONE]\n\n"
    );
  }) as typeof fetch);

  assert.equal(res.status, 200);
  assert.equal(await res.text(), "- 主导高并发订单服务开发");
});

test("polish falls back to server DEEPSEEK_API_KEY when client omits apiKey", async () => {
  const prevKey = process.env.DEEPSEEK_API_KEY;
  try {
    process.env.DEEPSEEK_API_KEY = "sk-env-fallback";
    const req = new Request("http://localhost/api/polish", {
      method: "POST",
      body: JSON.stringify({ content: "Built distributed queue" }),
    });

    const res = await handleDeepSeekPolishRequest(req, (async (_url, options) => {
      const headers = options?.headers as Record<string, string>;
      assert.equal(headers.Authorization, "Bearer sk-env-fallback");
      return new Response(
        'data: {"choices":[{"delta":{"content":"Architected distributed queue"}}]}\n\ndata: [DONE]\n\n'
      );
    }) as typeof fetch);

    assert.equal(res.status, 200);
    assert.equal(await res.text(), "Architected distributed queue");
  } finally {
    if (prevKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prevKey;
  }
});

test("polish surfaces upstream 401 and 429 cleanly without leaking API key", async () => {
  for (const [status, expectedCode] of [
    [401, "invalidApiKey"],
    [429, "rateLimited"],
  ] as const) {
    const req = new Request("http://localhost/api/polish", {
      method: "POST",
      body: JSON.stringify({ content: "Some text", apiKey: "sk-secret-key" }),
    });
    const res = await handleDeepSeekPolishRequest(req, (async () =>
      new Response(JSON.stringify({ error: { message: "Auth failed for sk-secret-key" } }), {
        status,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch);
    assert.equal(res.status, status);
    const body = await res.json();
    assert.equal(body.code, expectedCode);
    assert.equal(JSON.stringify(body).includes("sk-secret-key"), false);
  }
});

test("migrateDeepSeekSettings preserves DeepSeek key from legacy v2 store", () => {
  const migrated = migrateDeepSeekSettings({
    models: [
      { id: "builtin:openai:gpt-5", provider: "openai", apiKey: "sk-openai" },
      { id: "builtin:deepseek:deepseek-flash", provider: "deepseek", apiKey: "sk-ds-legacy" },
    ],
  });
  assert.deepEqual(migrated, { deepseekApiKey: "sk-ds-legacy" });
});
