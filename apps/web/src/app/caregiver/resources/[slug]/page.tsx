import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BookOpen, Heart, Leaf, Sparkles } from "lucide-react";
import { CarePage, CarePageHeader, CareSection } from "@/components/care-workspace/CarePage";

type Card = { emoji: string; title: string; body: string; cta: string };

function slugify(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export default async function CaregiverResourceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("caregiver.resources");
  const tc = await getTranslations("common");
  const cards = (t.raw("cards") as Card[]) ?? [];
  const itemIndex = cards.findIndex((c) => slugify(c.title) === slug);
  const item = cards[itemIndex];
  if (!item) notFound();
  const Icon = [BookOpen, Heart, Leaf, Sparkles][itemIndex % 4];

  return (
    <CarePage width="narrow">
      <CarePageHeader
        title={item.title}
        description={t("subtitle", { learner: tc("aLearner"), inviter: tc("theParent") })}
        back={{ href: "/caregiver/resources", label: t("title") }}
      />
      <CareSection title={item.title} icon={<Icon className="size-5" />}>
        <article>
          <p className="text-base leading-relaxed text-ink-2">{item.body.replace(/\{learner\}/g, tc("aLearner"))}</p>
        </article>
      </CareSection>
    </CarePage>
  );
}
