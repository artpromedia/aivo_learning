import { z } from "zod";

const name = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
export const networkNodeSchema = z.object({ id: name, kind: z.enum(["keyboard", "cpu", "ram", "disk", "screen", "app", "kernel", "driver", "router", "computer", "book", "scheduler", "file-manager", "permission-manager"]) }).strict();
const role = z.enum(["input", "processing", "memory", "storage", "output", "software", "device", "object", "os-job"]);
const link = z.object({ from: name, to: name, up: z.boolean() }).strict();
export const networkActionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("classify"), role }).strict(),
  z.object({ op: z.literal("route"), from: name, to: name }).strict(),
  z.object({ op: z.literal("packets"), message: z.array(z.string().regex(/^[A-Z]$/)).min(3).max(12), size: z.number().int().min(1).max(4), arrivals: z.array(z.number().int().min(0).max(11)).max(24), lost: z.array(z.number().int().min(0).max(11)).max(12), ordered: z.boolean() }).strict(),
  z.object({ op: z.literal("protocol"), id: name, sender: z.enum(["v1", "v2"]), receiver: z.enum(["v1", "v2"]), hello: z.boolean(), requiresHello: z.boolean() }).strict(),
  z.object({ op: z.literal("capacity"), id: name, capacity: z.number().int().min(1).max(12), traffic: z.number().int().min(0).max(24), propagation: z.number().int().min(0).max(12) }).strict(),
]);
export const networkProgramSchema = z.object({ simulation: z.literal(true), nodes: z.array(networkNodeSchema).max(16), links: z.array(link).max(24), action: networkActionSchema }).strict().superRefine((p, ctx) => {
  const ids = new Set(p.nodes.map(n => n.id));
  if (ids.size !== p.nodes.length || p.links.some(l => !ids.has(l.from) || !ids.has(l.to)) || (p.action.op === "route" && (!ids.has(p.action.from) || !ids.has(p.action.to)))) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Unique nodes and known endpoints required" });
  if (p.action.op === "packets") {
    const count = Math.ceil(p.action.message.length / p.action.size);
    if ([...p.action.arrivals, ...p.action.lost].some(i => i >= count)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Packet index outside message" });
  }
});
export type NetworkProgram = z.infer<typeof networkProgramSchema>;
export const networkSnapshotSchema = z.object({ result: z.string().nullable(), path: z.array(z.string()), packets: z.array(z.object({ index: z.number().int(), text: z.string() }).strict()), missing: z.array(z.number().int()), ticks: z.number().int().nullable(), event: z.string().nullable() }).strict();
export type NetworkSnapshot = z.infer<typeof networkSnapshotSchema>;
export function runNetworkPath(input: NetworkProgram, budget = 512) {
  const p = networkProgramSchema.parse(input);
  if (!Number.isInteger(budget) || budget < 1 || budget > 4096) throw new RangeError("Invalid simulation budget");
  let work = 0;
  const tick = () => { if (++work > budget) throw new RangeError("Simulation budget exhausted"); };
  const initial: NetworkSnapshot = { result: null, path: [], packets: [], missing: [], ticks: null, event: null };
  const state: NetworkSnapshot = { ...initial, path: [], packets: [], missing: [] }, trace: NetworkSnapshot[] = [];
  const snapshot = (): NetworkSnapshot => ({ ...state, path: [...state.path], packets: state.packets.map(p => ({ ...p })), missing: [...state.missing] });
  const emit = (event: string) => { tick(); state.event = event; trace.push(snapshot()); };
  const a = p.action;
  if (a.op === "classify") {
    const roles: Record<z.infer<typeof networkNodeSchema>["kind"], z.infer<typeof role>> = { keyboard: "input", cpu: "processing", ram: "memory", disk: "storage", screen: "output", app: "software", kernel: "software", driver: "software", router: "device", computer: "device", book: "object", scheduler: "os-job", "file-manager": "os-job", "permission-manager": "os-job" };
    state.path = p.nodes.filter(n => { tick(); return roles[n.kind] === a.role; }).map(n => n.id).sort();
    state.result = state.path.join(", ") || "∅"; emit("classify " + a.role);
  } else if (a.op === "route") {
    const queue = [[a.from]], seen = new Set([a.from]); let found: string[] | undefined;
    while (queue.length) {
      tick(); const path = queue.shift()!; const node = path.at(-1)!;
      if (node === a.to) { found = path; break; }
      const next = p.links.filter(l => { tick(); return l.up && l.from === node; }).map(l => l.to).sort();
      for (const id of next) if (!seen.has(id)) { seen.add(id); queue.push([...path, id]); }
    }
    if (found) for (let i = 1; i <= found.length; i++) { state.path = found.slice(0, i); state.result = state.path.join(" → "); emit("visit " + found[i - 1]); }
    else { state.result = `unreachable ${a.from} → ${a.to}`; emit("no live directed route"); }
  } else if (a.op === "packets") {
    const parts = Array.from({ length: Math.ceil(a.message.length / a.size) }, (_, index) => ({ index, text: a.message.slice(index * a.size, (index + 1) * a.size).join("") }));
    for (const index of a.arrivals) {
      tick();
      if (!a.lost.includes(index) && !state.packets.some(p => p.index === index)) state.packets.push(parts[index]!);
      emit(a.lost.includes(index) ? "lost " + index : "arrival " + index);
    }
    state.missing = parts.filter(p => !state.packets.some(r => r.index === p.index)).map(p => p.index);
    if (a.ordered) state.packets.sort((a, b) => a.index - b.index);
    state.result = state.missing.length ? `missing ${state.missing.join(", ")}; received ${state.packets.map(p => p.text).join("") || "∅"}` : state.packets.map(p => p.text).join("");
    emit("reassemble by " + (a.ordered ? "index" : "arrival"));
  } else if (a.op === "protocol") {
    emit("format " + a.sender + " / " + a.receiver);
    state.result = `${a.id}: ` + (a.sender !== a.receiver ? "rejected (format)" : a.requiresHello && !a.hello ? "rejected (handshake)" : "accepted");
    emit("check format and handshake");
  } else {
    const batches = Math.ceil(a.traffic / a.capacity);
    state.ticks = 0; emit("transmit at most " + a.capacity + " packets per tick");
    state.ticks = a.traffic === 0 ? 0 : batches + a.propagation;
    state.result = `${a.id}: tx ${batches} + propagation ${a.traffic === 0 ? 0 : a.propagation} = ${state.ticks} ticks`;
    emit("no competing traffic; fixed propagation");
  }
  return { initial, trace, final: snapshot(), work };
}
export type NetworkMisconception = "memory-is-storage" | "wrong-component-role" | "hardware-is-software" | "ignore-failure" | "ignore-redundancy" | "arrival-is-order" | "delivery-is-reliable" | "format-is-enough" | "format-does-not-matter" | "capacity-is-traffic" | "capacity-erases-delay";
export function networkCounterfactuals(program: NetworkProgram): { program: NetworkProgram; misconception: NetworkMisconception }[] {
  const a = networkProgramSchema.parse(program), b = networkProgramSchema.parse(program);
  let names: [NetworkMisconception, NetworkMisconception];
  if (a.action.op === "classify" && b.action.op === "classify") {
    a.action.role = "memory"; b.action.role = "processing";
    names = [program.action.op === "classify" && program.action.role === "storage" ? "memory-is-storage" : "wrong-component-role", program.action.op === "classify" && program.action.role === "os-job" ? "hardware-is-software" : "wrong-component-role"];
  } else if (a.action.op === "route" && b.action.op === "route") {
    a.links = a.links.map(l => ({ ...l, up: true })); b.links = b.links.map(l => ({ ...l, up: false })); names = ["ignore-failure", "ignore-redundancy"];
  } else if (a.action.op === "packets" && b.action.op === "packets") {
    a.action.ordered = false; b.action.lost = []; names = ["arrival-is-order", "delivery-is-reliable"];
  } else if (a.action.op === "protocol" && b.action.op === "protocol") {
    a.action.hello = false; b.action.sender = b.action.receiver === "v1" ? "v2" : "v1"; names = ["format-is-enough", "format-does-not-matter"];
  } else if (a.action.op === "capacity" && b.action.op === "capacity") {
    a.action.traffic = 1; b.action.propagation = 0; names = ["capacity-is-traffic", "capacity-erases-delay"];
  } else throw new TypeError("Unsupported simulation action");
  return [a, b].map((program, i) => ({ program, misconception: names[i]! }));
}
