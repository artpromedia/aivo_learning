import * as React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDb } from "@/server/db/client";
import { getActor } from "@/server/core/http";
import { getPost } from "@/server/services/blog/service";
import { BlogEditor } from "@/components/admin/BlogEditor";

export const dynamic = "force-dynamic";

export default async function EditBlogPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  const post = actor ? await getPost(await getDb(), actor, id) : null;
  if (!post) notFound();

  return (
    <div>
      <Link href="/admin/blog" className="mb-4 inline-flex items-center gap-1.5 text-sm font-extrabold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Blog
      </Link>
      <h1 className="mb-5 font-heading text-[28px] font-bold text-ink">Edit post</h1>
      <BlogEditor
        initial={{
          id: post.id,
          slug: post.slug,
          title: post.title,
          excerpt: post.excerpt,
          body: post.body,
          tag: post.tag,
          emoji: post.emoji,
          authorName: post.authorName,
          status: post.status as "draft" | "published",
        }}
      />
    </div>
  );
}
