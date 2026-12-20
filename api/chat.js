const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 8000;

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Method not allowed." });
  }

  const { OPENAI_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;
  if (!OPENAI_API_KEY || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return response.status(503).json({ error: "AI service setup is incomplete. Please contact the site owner." });
  }

  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return response.status(401).json({ error: "Please sign in to use NEXORA." });

  try {
    const supabaseUrl = SUPABASE_URL.replace(/\/$/, "");
    const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`
      }
    });
    if (!userResponse.ok) return response.status(401).json({ error: "Your session is invalid or expired. Please sign in again." });

    const body = request.body;
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
      return response.status(400).json({ error: "Send between 1 and 20 messages." });
    }

    const messages = body.messages;
    if (messages[messages.length - 1]?.role !== "user") {
      return response.status(400).json({ error: "The last message must be from you." });
    }

    const validMessages = messages.every((message) =>
      message &&
      (message.role === "user" || message.role === "assistant") &&
      typeof message.content === "string" &&
      message.content.trim().length > 0 &&
      message.content.length <= MAX_MESSAGE_LENGTH
    );
    if (!validMessages) return response.status(400).json({ error: "One or more messages are invalid or too long." });

    const quotaResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_ai_request`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: "{}"
    });
    if (!quotaResponse.ok) {
      console.error("NEXORA could not verify the account's daily AI limit", quotaResponse.status);
      return response.status(503).json({ error: "Usage limits are unavailable right now. Please try again later." });
    }
    if (await quotaResponse.json() !== true) {
      return response.status(429).json({ error: "You’ve reached today’s chat limit. Please try again tomorrow." });
    }

    const aiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: "You are NEXORA, a helpful, clear, and thoughtful AI assistant. Be honest about uncertainty and do not claim to have performed actions you have not performed."
          },
          ...messages.map(({ role, content }) => ({ role, content: content.trim() }))
        ],
        max_tokens: 1200
      })
    });
    if (!aiResponse.ok) {
      console.error("OpenAI returned an unsuccessful response", aiResponse.status);
      return response.status(502).json({ error: "The AI provider could not complete this request. Please try again later." });
    }

    const result = await aiResponse.json();
    const reply = result.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return response.status(502).json({ error: "The AI provider returned an empty reply. Please try again." });
    }

    return response.status(200).json({ reply: reply.trim() });
  } catch (error) {
    console.error("NEXORA chat request failed", error);
    return response.status(502).json({ error: "NEXORA could not reach its AI service. Please try again later." });
  }
}
