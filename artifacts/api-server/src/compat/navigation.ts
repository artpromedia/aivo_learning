export function redirect(location: string): never {
  throw Object.assign(new Error("Redirect"), {status:307,location});
}
export const permanentRedirect = redirect;
export function notFound(): never { throw Object.assign(new Error("Not found"),{status:404}); }
