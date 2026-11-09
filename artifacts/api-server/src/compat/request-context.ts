import { AsyncLocalStorage } from "node:async_hooks";
import { parse, serialize } from "cookie";

export const requestContext = new AsyncLocalStorage<{
  request: Request;
  outgoingCookies: string[];
}>();

export function cookieStore(header: string | null, outgoing: string[] = []) {
  const values = parse(header ?? "");
  return {
    get(name: string) {
      return values[name] === undefined ? undefined : { name, value: values[name] };
    },
    getAll() { return Object.entries(values).map(([name,value])=>({name,value})); },
    has(name: string) { return values[name] !== undefined; },
    set(name: string | any, value?: string, options?: any) {
      if (typeof name === "object") {
        const {name:n,value:v,...opts} = name;
        this.set(n,v,opts);
        return;
      }
      values[name] = value ?? "";
      outgoing.push(serialize(name, value ?? "", options ?? {}));
    },
    delete(name: string) {
      delete values[name];
      outgoing.push(serialize(name,"",{path:"/",maxAge:0}));
    },
  };
}
export async function cookies() {
  const ctx = requestContext.getStore();
  if (!ctx) throw new Error("Cookies require an active request.");
  return cookieStore(ctx.request.headers.get("cookie"),ctx.outgoingCookies);
}
export async function headers() {
  const ctx = requestContext.getStore();
  if (!ctx) throw new Error("Headers require an active request.");
  return ctx.request.headers;
}
