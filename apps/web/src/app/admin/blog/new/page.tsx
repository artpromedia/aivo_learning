import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BlogEditor } from "@/components/admin/BlogEditor";

export const dynamic = "force-dynamic";

export default function NewBlogPostPage() {
  return (
    <div>
      <Link href="/admin/blog" className="mb-4 inline-flex items-center gap-1.5 text-sm font-extrabold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Blog
      </Link>
      <h1 className="mb-5 font-heading text-[28px] font-bold text-ink">New post</h1>
      <BlogEditor />
    </div>
  );
}
