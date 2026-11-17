export const todayCommandId = () => typeof globalThis.crypto?.randomUUID === "function"
  ? globalThis.crypto.randomUUID() : `today-${Date.now()}-${Math.random().toString(36).slice(2)}`;
