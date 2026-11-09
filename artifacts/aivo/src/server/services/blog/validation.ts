import { z } from "zod";

/** Request body for creating a blog post. */
export const BlogBody = z.object({
  title: z.string().min(1).max(200),
  slug: z.string().max(120).optional(),
  excerpt: z.string().max(400).optional(),
  body: z.string().max(50_000).optional(),
  tag: z.string().max(40).optional(),
  emoji: z.string().max(8).optional(),
  authorName: z.string().max(80).optional(),
  status: z.enum(["draft", "published"]).optional(),
  readMinutes: z.number().int().min(1).max(120).optional(),
});

/** Request body for updating a post (all fields optional). */
export const BlogPatchBody = BlogBody.partial();
