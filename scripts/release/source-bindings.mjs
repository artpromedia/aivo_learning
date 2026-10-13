import { blankSourceComments } from "./source-comments.mjs";

export function blankSourceBindingBrackets(source, { jsx = false } = {}) {
  return blankSourceComments(source, { jsx, blankComments: false, blankBindings: true });
}
