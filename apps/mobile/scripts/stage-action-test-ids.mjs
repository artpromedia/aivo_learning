export function stageActionTestIds(source) {
  const attributes = [...source.matchAll(/<StageAction\b[^>]*?\bactionId\s*=\s*(?:"([^"]+)"|'([^']+)'|\{\x60([^\x60$]*)\$\{)/g)];
  return {
    ids: attributes.flatMap((match) => match[1] || match[2] ? [match[1] ?? match[2]] : []),
    prefixes: attributes.flatMap((match) => match[3] ? [match[3]] : []),
  };
}
