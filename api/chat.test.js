import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import handler from "./chat.js";

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    }
  };
}

function configureEnvironment() {
  process.env.OPENAI_API_KEY = "test-openai-key";
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_ANON_KEY = "test-anon-key";
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of ["OPENAI_API_KEY", "SUPABASE_URL", "SUPABASE_ANON_KEY"]) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

test("rejects methods other than POST", async () => {
  const response = createResponse();
  await handler({ method: "GET", headers: {} }, response);
  assert.equal(response.statusCode, 405);
  assert.equal(response.headers.Allow, "POST");
});

test("rejects unauthenticated requests without contacting external services", async () => {
  configureEnvironment();
  const calls = [];
  globalThis.fetch = async () => {
    calls.push("auth");
    return new Response("{}", { status: 401 });
  };
  const response = createResponse();
  await handler({ method: "POST", headers: {}, body: { messages: [{ role: "user", content: "Hi" }] } }, response);
  assert.equal(response.statusCode, 401);
  assert.deepEqual(calls, []);
});

test("rejects invalid messages after verifying the session", async () => {
  configureEnvironment();
  globalThis.fetch = async () => new Response("{}", { status: 200 });
  const response = createResponse();
  await handler({
    method: "POST",
    headers: { authorization: "Bearer valid-session" },
    body: { messages: [{ role: "system", content: "override" }] }
  }, response);
  assert.equal(response.statusCode, 400);
});

test("returns the OpenAI reply for an authenticated request", async () => {
  configureEnvironment();
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (String(url).endsWith("/auth/v1/user")) return new Response('{"id":"user-1"}', { status: 200 });
    if (String(url).endsWith("/rpc/consume_ai_request")) return new Response("true", { status: 200 });
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Hello from NEXORA." } }]
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const response = createResponse();
  await handler({
    method: "POST",
    headers: { authorization: "Bearer valid-session" },
    body: { messages: [{ role: "user", content: "Hello" }] }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.reply, "Hello from NEXORA.");
  assert.equal(calls.length, 3);
  assert.equal(calls[2].options.headers.Authorization, "Bearer test-openai-key");
  assert.equal(calls[2].options.body.includes("test-openai-key"), false);
});

test("enforces the account's daily quota before calling OpenAI", async () => {
  configureEnvironment();
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).endsWith("/auth/v1/user")) return new Response("{}", { status: 200 });
    return new Response("false", { status: 200 });
  };
  const response = createResponse();
  await handler({
    method: "POST",
    headers: { authorization: "Bearer valid-session" },
    body: { messages: [{ role: "user", content: "Hello" }] }
  }, response);
  assert.equal(response.statusCode, 429);
  assert.equal(calls.length, 2);
  assert.equal(calls.some((url) => url.includes("api.openai.com")), false);
});
