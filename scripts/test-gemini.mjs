import { approvedModel } from '../core/model.js';
if (process.env.NODE_TEST_CONTEXT) process.exit(0); // Never run a live probe under node --test.
const model = approvedModel(process.env);
if (!model) throw new Error('MODEL_NOT_APPROVED');
const key = process.env.GEMINI_API_KEY;

if (!key) {
  console.error("GEMINI_KEY_MISSING");
  process.exit(1);
}

try {
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/interactions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key,
        "Api-Revision": "2026-05-20"
      },
      body: JSON.stringify({
        model,
        store: false,
        generation_config: {max_output_tokens: 350, thinking_level: "minimal"},
        input: "請用繁體中文，30字以內回答：平常會演講，上台卻緊張，今天可以先做什麼？"
      }),
      signal: AbortSignal.timeout(15000)
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("GEMINI_ERROR", response.status);
    process.exit(1);
  }

  const answer = data.steps
    ?.at(-1)?.content
    ?.filter(item => item.type === "text")
    .map(item => item.text)
    .join("");

  if (!answer) {
    console.error("EMPTY_RESPONSE");
    process.exit(1);
  }

  console.log("GEMINI_CONNECTED");
  console.log("Model:", model);
  console.log("Answer:", answer.slice(0, 150));

} catch {
  console.error("GEMINI_CONNECTION_FAILED");
  process.exit(1);
}
