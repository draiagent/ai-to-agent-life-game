// The allowlist never supplies a default model.
export function approvedModel(env) {
  const id = env.GEMINI_MODEL?.trim();
  return id === 'gemini-3.5-flash-lite' ? id : null;
}
