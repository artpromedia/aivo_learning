type SignedLink = { from: string; to: string; sign?: "positive" | "negative" };

/** A classroom feedback trace has at most one outgoing influence per node.
 * Positive means change in the same direction, not a beneficial consequence. */
export function feedbackType(nodes: readonly { id: string }[], links: readonly SignedLink[]): string {
  const outgoing = new Map<string, SignedLink>();
  for (const edge of links) {
    if (!edge.sign || outgoing.has(edge.from)) throw new Error("Feedback traces need signed links and one outgoing influence per node");
    outgoing.set(edge.from, edge);
  }
  const signs = new Set<number>();
  for (const node of nodes) {
    const seen = new Map<string, number>(), factors: number[] = [];
    let current = node.id;
    while (!seen.has(current) && outgoing.has(current)) {
      seen.set(current, factors.length);
      const edge = outgoing.get(current)!;
      factors.push(edge.sign === "positive" ? 1 : -1); current = edge.to;
    }
    if (seen.has(current)) signs.add(factors.slice(seen.get(current)!).reduce((a, b) => a * b, 1));
  }
  return signs.size === 0 ? "no closed feedback" : signs.size > 1 ? "mixed feedback" : signs.has(1) ? "amplifying feedback" : "balancing feedback";
}
