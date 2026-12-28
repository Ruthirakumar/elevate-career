import type { Metadata } from "next";
import { NotConnected } from "@/components/dashboard/not-connected";
import { Panel } from "@/components/dashboard/widgets";
import { PageHeader } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { LearningSettings } from "@/types/dashboard";
import { LearningForm } from "./learning-form";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Settings" };

async function loadLearningSettings(): Promise<LearningSettings | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("learning_settings")
    .select("weak_threshold, weak_min_answers, mastery_threshold, mastery_min_answers, daily_target")
    .maybeSingle();
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return null;
    throw new Error(`Couldn't load settings: ${error.message}`);
  }
  if (!data) return null;
  return {
    weakThreshold: data.weak_threshold,
    weakMinAnswers: data.weak_min_answers,
    masteryThreshold: data.mastery_threshold,
    masteryMinAnswers: data.mastery_min_answers,
    dailyTarget: data.daily_target,
  };
}

export default async function SettingsPage() {
  await requireRole("admin");
  const settings = await loadLearningSettings();
  return (
    <>
      <PageHeader title="Settings" description="Platform-wide rules. Changes apply to every dashboard straight away." />
      <div className="max-w-3xl">
        <Panel
          title="Learning rules"
          description="Used by dashboards, recommendations and progress reports. No AI is involved: these are simple rules."
        >
          {settings ? <LearningForm settings={settings} /> : <NotConnected what="Learning rules" />}
        </Panel>
      </div>
    </>
  );
}
