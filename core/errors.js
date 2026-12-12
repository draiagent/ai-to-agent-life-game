// C-1. The first failing step is distinct from the terminal status.
export const ERROR_STEPS = Object.freeze({
  READ01: 1, AUTH01: 1, INT02: 2, SEL03: 3, HASH04: 4,
  SKILL04: 4, MERGE05: 5, CHECK06: 6, SYS06: 6, ACT07: 7
});

export function errorRecord(code, exhausted = false) {
  if (typeof code !== 'string' || !Object.hasOwn(ERROR_STEPS, code)) {
    throw new TypeError('UNKNOWN_CODE');
  }
  return Object.freeze({
    code, step: ERROR_STEPS[code],
    terminal: exhausted || code === 'SYS06' ? 'SYS06' : null
  });
}
