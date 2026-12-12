export default function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).end();
  }

  const checks = {
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    supabase_url: Boolean(process.env.SUPABASE_URL?.trim()),
    supabase_key: Boolean(
      process.env.SUPABASE_PUBLISHABLE_KEY?.trim()
    )
  };

  const ready = Object.values(checks).every(Boolean);

  res.setHeader("Cache-Control", "no-store");

  return res.status(ready ? 200 : 503).json({
    project: "ai-to-agent-life-game",
    status: ready ? "READY" : "INCOMPLETE",
    checks
  });
}
