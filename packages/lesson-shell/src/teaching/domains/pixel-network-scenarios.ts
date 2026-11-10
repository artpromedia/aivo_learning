import type { NetworkProgram } from "./pixel-network-path.js";

export const NETWORK_FOCUSES = ["part-jobs", "computing-devices", "device-flow", "app-hardware", "packet-message", "protocol-rules", "software-layers", "recovering-route", "os-jobs", "capacity-delay"] as const;
export type NetworkFocus = typeof NETWORK_FOCUSES[number];
export const NETWORK_SCENARIOS = [
  { id: "lab-simulation", prefix: "lab", message: "SUN", capacity: 2, traffic: 5, delay: 2 },
  { id: "library-simulation", prefix: "library", message: "MAP", capacity: 3, traffic: 7, delay: 3 },
  { id: "studio-simulation", prefix: "studio", message: "BAG", capacity: 2, traffic: 9, delay: 4 },
  { id: "museum-simulation", prefix: "museum", message: "OWL", capacity: 4, traffic: 9, delay: 1 },
] as const;
export type NetworkScenario = typeof NETWORK_SCENARIOS[number];
export function networkProgram(s: NetworkScenario, focus: NetworkFocus): NetworkProgram {
  const id = (x: string) => `${s.prefix}-${x}`;
  const nodes: NetworkProgram["nodes"] = [
    { id: id("keyboard"), kind: "keyboard" }, { id: id("cpu"), kind: "cpu" }, { id: id("ram"), kind: "ram" }, { id: id("disk"), kind: "disk" }, { id: id("screen"), kind: "screen" },
    { id: id("app"), kind: "app" }, { id: id("kernel"), kind: "kernel" }, { id: id("driver"), kind: "driver" }, { id: id("router"), kind: "router" }, { id: id("backup"), kind: "router" },
    { id: id("laptop"), kind: "computer" }, { id: id("book"), kind: "book" }, { id: id("scheduler"), kind: "scheduler" }, { id: id("file-manager"), kind: "file-manager" }, { id: id("permission-manager"), kind: "permission-manager" },
  ];
  if (focus === "recovering-route") {
    const endpoint = nodes.find(n => n.kind === "screen")!; endpoint.id = id("new-computer"); endpoint.kind = "computer";
  }
  const path = focus === "device-flow" ? ["keyboard", "cpu", "disk", "screen"] : focus === "recovering-route" ? ["laptop", "backup", "router", "new-computer"] : ["app", "kernel", "driver", "screen"];
  const links: NetworkProgram["links"] = path.slice(1).map((to, i) => ({ from: id(path[i]!), to: id(to), up: true }));
  links.push({ from: id(path[0]!), to: id(path.at(-1)!), up: false });
  if (focus === "recovering-route") links.push({ from: id("laptop"), to: id("router"), up: false });
  const action: NetworkProgram["action"] = focus === "part-jobs" ? { op: "classify", role: "storage" }
    : focus === "computing-devices" ? { op: "classify", role: "device" }
    : focus === "os-jobs" ? { op: "classify", role: "os-job" }
    : focus === "packet-message" ? { op: "packets", message: s.message.split(""), size: 1, arrivals: [2, 0, 1, 1], lost: [0], ordered: true }
    : focus === "protocol-rules" ? { op: "protocol", id: id("message"), sender: "v1", receiver: "v1", hello: true, requiresHello: true }
    : focus === "capacity-delay" ? { op: "capacity", id: id("transfer"), capacity: s.capacity, traffic: s.traffic, propagation: s.delay }
    : { op: "route", from: id(path[0]!), to: id(path.at(-1)!) };
  return { simulation: true, nodes, links, action };
}
