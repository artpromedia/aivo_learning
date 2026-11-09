/** Type-only stand-ins for `next` (Metadata etc.). */
export type Metadata = {
  title?: string | { default?: string; template?: string; absolute?: string } | null;
  description?: string | null;
  [key: string]: unknown;
};
export type Viewport = Record<string, unknown>;
export namespace MetadataRoute {
  export type Robots = Record<string, unknown>;
  export type Sitemap = Array<Record<string, unknown>>;
  export type Manifest = Record<string, unknown>;
}
export type NextPage = unknown;
