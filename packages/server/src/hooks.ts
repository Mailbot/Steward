// The Claude Code settings that send a session's hooks to a Steward server: one HTTP hook per
// event, with the token. Put them in ~/.claude/settings.json for every project, or in a project's
// .claude/settings.local.json for one (never a settings file you commit: they hold your token). A
// hook that may wait for your answer (a question, leave to use a tool, or the end of a turn) is
// given four minutes; the rest are told and answered at once, and so is the end of a turn unless
// the server can write speech down and you are playing. If the server cannot be reached, Claude
// Code carries on as if there were no hook.
//
// A session starts with its first prompt: Claude Code sends SessionStart only to commands, which the
// Steward plugin uses. No Node imports here: the sign-in page builds the same settings in the browser.

/** Each event sent, what it matches ('*': every tool), how long Claude Code waits, in seconds, and
 * whether it only tells (so a question, which matches every tool too, is held by its own hook alone,
 * and every other tool waits seconds at most, not minutes). */
export const HOOK_EVENTS: readonly (readonly [event: string, matcher: string | null, timeout: number, tells?: boolean])[] = [
  ['UserPromptSubmit', null, 10],
  ['PreToolUse', 'AskUserQuestion', 240],
  ['PreToolUse', '*', 10, true],
  ['PostToolUse', '*', 10],
  ['PermissionRequest', '*', 240],
  ['Notification', null, 10],
  ['Stop', null, 240],
  ['SessionEnd', null, 5],
];

/** The settings for a server at `server` (its address, e.g. http://192.168.1.20:8090), with its
 * token if it needs one. */
export function hookSettings(server: string, token: string | null): { hooks: Record<string, unknown[]> } {
  const url = `${server.replace(/\/+$/, '')}/api/hook`;
  const hooks: Record<string, unknown[]> = {};
  for (const [event, matcher, timeout, tells] of HOOK_EVENTS) {
    const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(tells ? { 'X-Steward-Hook': 'tell' } : {}) };
    const hook = { type: 'http', url, timeout, ...(Object.keys(headers).length ? { headers } : {}) };
    (hooks[event] ??= []).push({ ...(matcher ? { matcher } : {}), hooks: [hook] });
  }
  return { hooks };
}
