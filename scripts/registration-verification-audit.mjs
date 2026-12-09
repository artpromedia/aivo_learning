// Follow the local calls used by the registration route. A token write alone
// does not show that a verification message is queued or sent.
export function registrationQueuesVerification(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const route = /^[ \t]*app\.post\(\s*["']\/api\/auth\/register["'],([\s\S]*?)(?=^[ \t]*app\.(?:post|get|put|patch|delete)\(|(?![\s\S]))/m.exec(code)?.[1] ?? "";
  // Top-level helper definitions in the route module end at an unindented brace.
  const body = name => new RegExp(`^(?:export )?(?:async )?function ${name}\\s*\\([\\s\\S]*?^\\}`, "m").exec(code)?.[0] ?? "";
  const sends = block => /\bfetch\(\s*[`"'][^`"'\n]*\/api\/comms\/internal\/verify-email[`"']/.test(block);
  if (sends(route)) return true;
  if (["issueAndSendEmailVerification", "sendVerificationEmail"].some(name =>
    new RegExp(`\\bawait\\s+${name}\\s*\\(`).test(route) && sends(body(name)))) return true;
  const queue = body("queueEmailVerification");
  return /\bawait\s+queueEmailVerification\(\s*tx\s*,/.test(route) &&
    /\.insert\(\s*emailVerificationTokens\s*\)/.test(queue) &&
    /\.insert\(\s*emailOutbox\s*\)/.test(queue) &&
    /templateAlias\s*:\s*["']verify_email["']/.test(queue) &&
    /\bawait\s+dispatchEmailVerification\(/.test(route) && sends(body("dispatchEmailVerification"));
}
