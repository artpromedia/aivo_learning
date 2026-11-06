/**
 * Stable field paths: how a variant addresses the English field it
 * localizes, relative to its unit.
 *
 *   path   = name *( "." name / "[" index "]" / "[#" id "]" / "[" quoted "]" )
 *   name   = (ALPHA / "_" / "$") *(ALPHA / DIGIT / "_" / "$")
 *   index  = 1*DIGIT
 *   id     = 1*(any character but "]" and "\", or "\" followed by any character)
 *   quoted = a JSON string, for object keys that are not names
 *
 * An array is addressed by `[#id]` when every element is an object with a
 * unique, non-empty string `id`, and by `[index]` otherwise, so reordering
 * id-bearing arrays keeps every path.
 *
 * Examples: `lesson.steps[#l3].choices[0].t`, `choices[#b].label`,
 * `answer.accepted["link:0"][0]`.
 */

export type PathSegment =
  | { type: "key"; name: string }
  | { type: "index"; index: number }
  | { type: "id"; id: string };

const NAME = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function formatKey(name: string, first: boolean): string {
  if (NAME.test(name)) return first ? name : `.${name}`;
  return `[${JSON.stringify(name)}]`;
}

function escapeId(id: string): string {
  return id.replace(/[\\\]]/g, (c) => `\\${c}`);
}

/** Segments → path string. */
export function formatFieldPath(segments: readonly PathSegment[]): string {
  if (segments.length === 0) throw new Error("a field path needs at least one segment");
  let out = "";
  segments.forEach((segment, i) => {
    if (segment.type === "key") out += formatKey(segment.name, i === 0);
    else if (segment.type === "index") {
      if (i === 0) throw new Error("a field path must start with a key");
      if (!Number.isInteger(segment.index) || segment.index < 0) throw new Error(`invalid index ${segment.index}`);
      out += `[${segment.index}]`;
    } else {
      if (i === 0) throw new Error("a field path must start with a key");
      if (segment.id.length === 0) throw new Error("an id selector needs a non-empty id");
      out += `[#${escapeId(segment.id)}]`;
    }
  });
  return out;
}

/** Path string → segments. Throws on a malformed path. */
export function parseFieldPath(path: string): PathSegment[] {
  const segments: PathSegment[] = [];
  let i = 0;
  const fail = (why: string): never => {
    throw new Error(`invalid field path "${path}" at ${i}: ${why}`);
  };
  const readName = () => {
    const match = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(path.slice(i));
    if (!match) fail("expected a name");
    i += match![0].length;
    return match![0];
  };
  if (path.startsWith("[\"")) {
    // A first key that is not a name.
  } else {
    segments.push({ type: "key", name: readName() });
  }
  while (i < path.length) {
    const c = path[i];
    if (c === ".") {
      i += 1;
      segments.push({ type: "key", name: readName() });
    } else if (c === "[") {
      const next = path[i + 1];
      if (next === "#") {
        i += 2;
        let id = "";
        while (i < path.length && path[i] !== "]") {
          if (path[i] === "\\") {
            if (i + 1 >= path.length) fail("dangling escape");
            id += path[i + 1];
            i += 2;
          } else {
            id += path[i];
            i += 1;
          }
        }
        if (path[i] !== "]") fail("unterminated id selector");
        if (id.length === 0) fail("empty id selector");
        i += 1;
        segments.push({ type: "id", id });
      } else if (next === "\"") {
        // A JSON string up to the matching unescaped quote, then "]".
        let j = i + 2;
        while (j < path.length && path[j] !== "\"") j += path[j] === "\\" ? 2 : 1;
        if (path[j] !== "\"" || path[j + 1] !== "]") fail("unterminated quoted key");
        let name: string;
        try {
          name = JSON.parse(path.slice(i + 1, j + 1)) as string;
        } catch {
          return fail("bad quoted key");
        }
        segments.push({ type: "key", name });
        i = j + 2;
      } else {
        const match = /^\[(0|[1-9][0-9]*)\]/.exec(path.slice(i));
        if (!match) fail("expected [index], [#id] or [\"key\"]");
        segments.push({ type: "index", index: Number(match![1]) });
        i += match![0].length;
      }
    } else {
      fail(`unexpected "${c}"`);
    }
  }
  if (segments.length === 0 || segments[0].type !== "key") fail("a field path must start with a key");
  return segments;
}

/** True when `path` parses and formats back to itself (the canonical spelling). */
export function isCanonicalFieldPath(path: string): boolean {
  try {
    return formatFieldPath(parseFieldPath(path)) === path;
  } catch {
    return false;
  }
}

/**
 * The rule pattern of a path: keys joined by ".", every array selector
 * reduced to "[]". `lesson.steps[#l3].choices[0].t` → `lesson.steps[].choices[].t`.
 */
export function fieldPathPattern(segments: readonly PathSegment[]): string {
  let out = "";
  for (const segment of segments) {
    if (segment.type === "key") out += out.length === 0 ? segment.name : `.${segment.name}`;
    else out += "[]";
  }
  return out;
}
