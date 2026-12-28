import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getAiSettings, spendThisMonth } from "@/services/ai/usage";
import { getTaxonomy } from "@/services/questions";
import { GenerateForm } from "./generate-form";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Generate questions" };

export default async function GeneratePage({ searchParams }: PageProps<"/admin/questions/generate">) {
  await requireRole("admin");
  const [taxonomy, settings, spent, sp] = await Promise.all([getTaxonomy(), getAiSettings(), spendThisMonth(), searchParams]);
  const topic = typeof sp.topic === "string" && taxonomy.some((s) => s.topics.some((t) => t.id === sp.topic)) ? sp.topic : undefined;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href="/admin/questions">
          <ArrowLeft aria-hidden /> Question bank
        </Link>
      </Button>
      <PageHeader
        title="Generate questions with Claude"
        description="Questions are written once, checked, reviewed and then reused by every student, so Claude is never called when a child practises."
      />
      <GenerateForm
        taxonomy={taxonomy}
        initialTopicId={topic}
        settings={{
          generationEnabled: settings.generationEnabled,
          crossCheckEnabled: settings.crossCheckEnabled,
          maxItemsPerJob: settings.maxItemsPerJob,
          monthlyBudgetUsd: settings.monthlyBudgetUsd,
          spentUsd: spent,
          model: settings.model,
          prices: settings.prices,
        }}
      />
    </>
  );
}
