import { cookieStore } from "./request-context";

export class NextRequest extends Request {
  get nextUrl() {
    const url = new URL(this.url) as URL & {clone:()=>URL};
    url.clone = () => new URL(this.url);
    return url;
  }
  get cookies() { return cookieStore(this.headers.get("cookie")); }
}
export class NextResponse extends Response {
  get cookies() {
    const self = this;
    const outgoing: string[] = [];
    const store = cookieStore(null,outgoing);
    const set = store.set.bind(store);
    const del = store.delete.bind(store);
    return {
      ...store,
      set(...args: any[]) {
        set(args[0],args[1],args[2]);
        for (const cookie of outgoing.splice(0)) self.headers.append("set-cookie",cookie);
      },
      delete(name: string) {
        del(name);
        for (const cookie of outgoing.splice(0)) self.headers.append("set-cookie",cookie);
      },
    };
  }
  static json(data: unknown, init?: ResponseInit) {
    const headers = new Headers(init?.headers);
    headers.set("content-type","application/json; charset=utf-8");
    return new NextResponse(JSON.stringify(data), {...init,headers});
  }
  static redirect(url: string | URL, status: number | {status?:number} = 307) {
    return new NextResponse(null,{status:typeof status==="number"?status:status.status??307,headers:{location:String(url)}});
  }
}
export function after(task: (()=>unknown) | Promise<unknown>) {
  queueMicrotask(() => { void Promise.resolve(typeof task==="function"?task():task); });
}
