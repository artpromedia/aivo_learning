// =============================================================================
// source-comments.mjs — the comments of a TypeScript / TSX source, blanked, for
// the public-claims gate (scripts/check-public-claims.mjs). Pure, Node-only.
// -----------------------------------------------------------------------------
// The launch-scope rules judge RENDERED copy, so comment text is not public
// text. A line-level heuristic ("the line starts with // or *", "the last /*
// on the line opens a comment") fails open: a string such as "/api/*" put the
// rest of the file in "comment" mode, and `{/* hero */} <p>…</p>` skipped the
// rendered copy after the comment. This tokenizer tracks the constructs in
// which "//" and "/*" are NOT comments — string, template and regular
// expression literals, JSX attribute strings and JSX text — and blanks only
// real comments, character for character (newlines kept), so line and column
// numbers are unchanged and everything else on a line is still judged.
//
// FAIL-CLOSED by construction: whenever a construct cannot be classified with
// confidence it is kept as TEXT (judged), never blanked:
//   * a "/*" with no closing "*/" anywhere later is not a comment;
//   * "//" right after ":" (a URL scheme, "https://") is not a comment;
//   * a "/" that could be a regular expression but does not close on its line
//     is a division;
//   * inside JSX text nothing is a comment ("//" and "/*" are literal text);
//     a JSX comment is `{/* … */}`, which is a comment inside an expression.
// A mis-detected JSX start (a generic arrow `<T,>(…)` in a .tsx file) can only
// make code look like JSX TEXT, whose comments are then judged — never the
// reverse.
// =============================================================================

const ID_CHAR_RE = /[A-Za-z0-9_$ -￿]/;
const ID_START_RE = /[A-Za-z_$ -￿]/;
/** Tokens after which "/" starts a regular expression and "<" (in TSX) a JSX element. */
const OPERAND_START_PUNCT = new Set(["", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^"]);
const OPERAND_START_WORDS = new Set(["return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await", "default"]);

/**
 * Blank every comment of `src` (a .ts or .tsx source): each comment character
 * becomes a space, newlines are kept.
 * @param {string} src
 * @param {{jsx?: boolean, blankComments?: boolean, blankBindings?: boolean}} [opts]
 * @returns {string}
 */
export function blankSourceComments(src, { jsx = false, blankComments = true, blankBindings = false } = {}) {
  const text = String(src ?? "");
  const n = text.length;
  const out = text.split("");
  const blank = (from, to) => {
    for (let k = from; k < to && k < n; k++) if (out[k] !== "\n" && out[k] !== "\r") out[k] = " ";
  };
  // Context stack: code (with its own brace depth), template, jsxTag, jsxChildren.
  const stack = [{ mode: "code", depth: 0 }];
  let lastSig = ""; // the last significant token class in code: a punctuation char, or "x" for an operand
  let lastWord = "";
  let declarationKeyword = false;
  const top = () => stack[stack.length - 1];
  const operandStarts = () => OPERAND_START_PUNCT.has(lastSig) || (lastSig === "x" && OPERAND_START_WORDS.has(lastWord));

  /** A block comment starting at i: blank it and return the index after it, or -1 (unterminated: not a comment). */
  const blockComment = (i) => {
    const end = text.indexOf("*/", i + 2);
    if (end < 0) return -1;
    if (blankComments) blank(i, end + 2);
    return end + 2;
  };
  /** A line comment starting at i: blank it and return the index of the newline (or n). */
  const lineComment = (i) => {
    let j = i;
    while (j < n && text[j] !== "\n") j++;
    if (blankComments) blank(i, j);
    return j;
  };
  /** Is the "//" at i a URL scheme separator ("https://")? Then it is text, never a comment. */
  const urlScheme = (i) => i > 0 && text[i - 1] === ":";

  let i = 0;
  while (i < n) {
    const frame = top();
    const c = text[i];
    const next = text[i + 1];

    if (frame.mode === "template") {
      if (c === "\\") i += 2;
      else if (c === "`") {
        stack.pop();
        lastSig = "x";
        lastWord = "";
        i++;
      } else if (c === "$" && next === "{") {
        stack.push({ mode: "code", depth: 0 });
        lastSig = "{";
        i += 2;
      } else i++;
      continue;
    }

    if (frame.mode === "jsxChildren") {
      // JSX text: nothing here is a comment or a string.
      if (c === "{") {
        stack.push({ mode: "code", depth: 0 });
        lastSig = "{";
        i++;
      } else if (c === "<") {
        const closing = next === "/";
        stack.push({ mode: "jsxTag", closing });
        i += closing ? 2 : 1;
      } else i++;
      continue;
    }

    if (frame.mode === "jsxTag") {
      if (c === '"' || c === "'") {
        // JSX attribute string: no escapes, may span lines.
        const end = text.indexOf(c, i + 1);
        i = end < 0 ? n : end + 1;
      } else if (c === "{") {
        stack.push({ mode: "code", depth: 0 });
        lastSig = "{";
        i++;
      } else if (c === "/" && next === "*") {
        const after = blockComment(i);
        i = after < 0 ? i + 1 : after;
      } else if (c === "/" && next === "/" && !urlScheme(i)) {
        i = lineComment(i);
      } else if (c === "/" && next === ">") {
        // Self-closing element: back to the enclosing children or code.
        stack.pop();
        if (top().mode === "code") {
          lastSig = "x";
          lastWord = "";
        }
        i += 2;
      } else if (c === ">") {
        if (frame.closing) {
          stack.pop(); // the closing tag
          if (top().mode === "jsxChildren") stack.pop(); // the element it closes
          if (top().mode === "code") {
            lastSig = "x";
            lastWord = "";
          }
        } else {
          stack[stack.length - 1] = { mode: "jsxChildren" };
        }
        i++;
      } else i++;
      continue;
    }

    // ---- code ----
    if (c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f" || c === "\v") {
      i++;
      continue;
    }
    if (c === "/" && next === "/") {
      if (urlScheme(i)) {
        // "https://" outside a string cannot be code: we are not where we think — keep it as text.
        i += 2;
        continue;
      }
      i = lineComment(i);
      continue;
    }
    if (c === "/" && next === "*") {
      const after = blockComment(i);
      if (after < 0) {
        lastSig = "/";
        lastWord = "";
        i++;
      } else i = after;
      continue;
    }
    if (c === "/") {
      if (operandStarts()) {
        // A regular expression literal — it must close on this line.
        let j = i + 1;
        let inClass = false;
        let closed = -1;
        while (j < n && text[j] !== "\n") {
          const d = text[j];
          if (d === "\\") j += 2;
          else if (d === "[") {
            inClass = true;
            j++;
          } else if (d === "]") {
            inClass = false;
            j++;
          } else if (d === "/" && !inClass) {
            closed = j;
            break;
          } else j++;
        }
        if (closed >= 0) {
          i = closed + 1;
          while (i < n && /[a-z]/i.test(text[i])) i++;
          lastSig = "x";
          lastWord = "";
          continue;
        }
      }
      lastSig = "/";
      lastWord = "";
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && text[j] !== c && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1;
      i = j < n && text[j] === c ? j + 1 : j;
      lastSig = "x";
      lastWord = "";
      continue;
    }
    if (c === "`") {
      stack.push({ mode: "template" });
      i++;
      continue;
    }
    if (c === "{") {
      frame.depth++;
      lastSig = "{";
      lastWord = "";
      i++;
      continue;
    }
    if (c === "}") {
      if (frame.depth === 0 && stack.length > 1) {
        stack.pop(); // back to the template, JSX tag or JSX children this expression belongs to
        lastSig = "x";
      } else {
        frame.depth = Math.max(0, frame.depth - 1);
        lastSig = "}";
      }
      lastWord = "";
      i++;
      continue;
    }
    if (c === "<" && jsx && operandStarts() && (next === ">" || ID_START_RE.test(next ?? ""))) {
      stack.push({ mode: "jsxTag", closing: false });
      i++;
      continue;
    }
    if (c === "[" && blankBindings && declarationKeyword && lastSig === "x") {
      const binding = /^\[\s*(?:[A-Za-z_$][A-Za-z0-9_$]*\s*,\s*)*[A-Za-z_$][A-Za-z0-9_$]*\s*,?\s*\]\s*=/.exec(text.slice(i));
      if (binding) {
        out[i] = " ";
        out[i + binding[0].lastIndexOf("]")] = " ";
      }
    }
    if (ID_CHAR_RE.test(c)) {
      let j = i;
      while (j < n && ID_CHAR_RE.test(text[j])) j++;
      declarationKeyword = lastSig !== "." && /^(const|let|var)$/.test(text.slice(i, j));
      lastWord = text.slice(i, j);
      lastSig = "x";
      i = j;
      continue;
    }
    lastSig = c;
    lastWord = "";
    i++;
  }
  return out.join("");
}
