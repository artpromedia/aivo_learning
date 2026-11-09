/** Browser stand-in: the DB lives behind the API. Loaders ignore this handle. */
export type Db = { readonly __browserDbHandle: true };
export async function getDb(): Promise<Db> {
  return { __browserDbHandle: true };
}
