import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Bell,
  BookOpenCheck,
  CalendarDays,
  Clock,
  Flame,
  Sparkles,
  Star,
  Target,
  Trophy,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { StatCard } from "@/components/dashboard/stat-card";
import { SubjectCard } from "@/components/dashboard/subject-card";
import { SampleDataBadge } from "@/components/dashboard/sample-data-badge";
import { ActivityChart } from "@/components/charts/activity-chart";
import { SUBJECT_THEMES } from "@/lib/subject-theme";

export const metadata: Metadata = { title: "Design system" };

/* ------------------------------------------------------------------ */
/* Sample data — design reference only, never shown to real users.     */
/* ------------------------------------------------------------------ */
const SAMPLE_SUBJECTS = [
  { name: "Mathematics", theme: "maths", progress: 68, topicsCompleted: 8, topicsTotal: 12, nextActivity: "Fractions: Mixed numbers" },
  { name: "English", theme: "english", progress: 54, topicsCompleted: 4, topicsTotal: 8, nextActivity: "Reading comprehension" },
  { name: "Verbal Reasoning", theme: "verbal", progress: 41, topicsCompleted: 3, topicsTotal: 7, nextActivity: "Letter codes" },
  { name: "Non-Verbal Reasoning", theme: "nonverbal", progress: 29, topicsCompleted: 2, topicsTotal: 7, nextActivity: "Rotations" },
];

const SAMPLE_ACTIVITY = [
  { day: "Mon", minutes: 35, questions: 18 },
  { day: "Tue", minutes: 50, questions: 26 },
  { day: "Wed", minutes: 25, questions: 12 },
  { day: "Thu", minutes: 60, questions: 31 },
  { day: "Fri", minutes: 30, questions: 20 },
  { day: "Sat", minutes: 45, questions: 28 },
  { day: "Sun", minutes: 55, questions: 34 },
];

const SAMPLE_TASKS = [
  { subject: "Mathematics", theme: "maths", title: "Percentages practice", due: "Today", progress: 70 },
  { subject: "English", theme: "english", title: "Synonyms quiz", due: "Tomorrow", progress: 40 },
  { subject: "Verbal Reasoning", theme: "verbal", title: "Number sequences", due: "Fri", progress: 0 },
];

const PALETTE = [
  { name: "Primary blue", token: "brand-blue", hex: "#2563EB", use: "Actions, links, Mathematics" },
  { name: "Secondary teal", token: "brand-teal", hex: "#14B8A6", use: "Progress, success, English" },
  { name: "Accent purple", token: "brand-purple", hex: "#8B5CF6", use: "Highlights, Verbal Reasoning" },
  { name: "Warm amber", token: "brand-amber", hex: "#F59E0B", use: "Streaks, stars, Non-Verbal" },
  { name: "Background", token: "background", hex: "#F8FAFC", use: "Page background" },
  { name: "Surface", token: "card", hex: "#FFFFFF", use: "Cards, popovers" },
  { name: "Main text", token: "foreground", hex: "#1E293B", use: "Headings, body" },
  { name: "Secondary text", token: "muted-foreground", hex: "#64748B", use: "Labels, captions" },
];

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-5">
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  // A development showcase with example data: hidden in production unless asked for.
  if (process.env.NODE_ENV === "production" && process.env.ELEVATE_SHOW_DESIGN_SYSTEM !== "1") notFound();
  return (
    <div className="bg-hero-glow">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Elevate home">
            <Logo size="sm" />
          </Link>
          <nav className="hidden gap-5 text-sm font-medium text-muted-foreground md:flex">
            {["brand", "colour", "type", "components", "dashboard", "charts"].map((s) => (
              <a key={s} href={`#${s}`} className="capitalize hover:text-foreground">
                {s}
              </a>
            ))}
          </nav>
          <Badge variant="purple">Phase 1 · Design system</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-16 px-4 py-12 sm:px-6">
        {/* BRAND */}
        <Section id="brand" title="Brand" description="Three rising steps and a spark of progress: learning that builds, step by step.">
          <div className="grid gap-5 md:grid-cols-3">
            <Card className="items-center justify-center py-10">
              <Logo size="lg" withTagline />
            </Card>
            <Card className="bg-brand-gradient items-center justify-center py-10 ring-0">
              <Logo size="lg" inverted withTagline />
            </Card>
            <Card className="flex-row items-end justify-center gap-6 py-10">
              <LogoMark size={64} />
              <LogoMark size={40} />
              <LogoMark size={24} />
              <LogoMark size={16} />
            </Card>
          </div>
        </Section>

        {/* COLOUR */}
        <Section id="colour" title="Colour" description="Brand palette from the spec. Each subject has a fixed colour so children recognise it instantly.">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {PALETTE.map((c) => (
              <Card key={c.token} className="gap-0 py-0">
                <div className="h-20 border-b" style={{ background: c.hex }} />
                <div className="space-y-0.5 p-4">
                  <p className="text-sm font-semibold">{c.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {c.hex} · {c.token}
                  </p>
                  <p className="text-xs text-muted-foreground">{c.use}</p>
                </div>
              </Card>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            {Object.entries(SUBJECT_THEMES)
              .filter(([k]) => k !== "default")
              .map(([key, t]) => {
                const Icon = t.icon;
                return (
                  <span key={key} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ${t.softBg} ${t.text}`}>
                    <Icon className="size-4" /> subject-{key}
                  </span>
                );
              })}
          </div>
        </Section>

        {/* TYPE */}
        <Section id="type" title="Typography" description="Inter, self-hosted by next/font. Tabular numbers for scores and timers.">
          <Card className="px-6">
            <div className="space-y-4">
              <p className="text-4xl font-extrabold tracking-tight sm:text-5xl">
                Elevate your <span className="text-brand-gradient">learning</span>
              </p>
              <p className="text-3xl font-bold">Heading 1 · 30/36 bold</p>
              <p className="text-xl font-bold">Heading 2 · 20/28 bold</p>
              <p className="text-base font-semibold">Heading 3 · 16/24 semibold</p>
              <p className="max-w-2xl text-base text-muted-foreground">
                Body · 16/24 regular. Clear, friendly copy that a ten-year-old can read on their own and a parent can scan in seconds.
              </p>
              <p className="text-sm text-muted-foreground">Caption · 14/20 — labels and helper text</p>
              <p className="text-3xl font-bold tabular-nums">00:24:59 · 87%</p>
            </div>
          </Card>
        </Section>

        {/* COMPONENTS */}
        <Section id="components" title="Components" description="shadcn/ui primitives themed for Elevate: 40px default controls, 48px large targets for children.">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Buttons</CardTitle>
                <CardDescription>Primary for the one main action per view.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                <Button>Start practice</Button>
                <Button variant="outline">Review answers</Button>
                <Button variant="secondary">Skip</Button>
                <Button variant="ghost">Cancel</Button>
                <Button variant="destructive">Archive</Button>
                <Button variant="link">View details</Button>
                <Button size="lg">
                  Begin mock exam <ArrowRight data-icon="inline-end" />
                </Button>
                <Button size="sm" variant="outline">
                  Small
                </Button>
                <Button size="icon" variant="outline" aria-label="Notifications">
                  <Bell />
                </Button>
                <Button disabled>Disabled</Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Badges & status</CardTitle>
                <CardDescription>Question lifecycle and feedback states.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Badge variant="outline">Draft</Badge>
                <Badge variant="info">AI validated</Badge>
                <Badge variant="warning">Pending review</Badge>
                <Badge variant="teal">Approved</Badge>
                <Badge variant="success">Published</Badge>
                <Badge variant="secondary">Archived</Badge>
                <Badge variant="destructive">Rejected</Badge>
                <Badge variant="purple">
                  <Sparkles data-icon="inline-start" /> AI generated
                </Badge>
                <SampleDataBadge />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Form controls</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="ds-name">Child&apos;s first name</Label>
                  <Input id="ds-name" placeholder="e.g. Amira" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ds-err">Username</Label>
                  <Input id="ds-err" defaultValue="amira!!" aria-invalid />
                  <p className="text-xs text-destructive">Use letters and numbers only.</p>
                </div>
                <div className="flex items-center justify-between rounded-xl border p-3">
                  <Label htmlFor="ds-timer">Timed practice</Label>
                  <Switch id="ds-timer" defaultChecked />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Progress & loading</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center gap-5">
                  <ProgressRing value={70} color="var(--brand-teal)" label="Mathematics" />
                  <ProgressRing value={43} color="var(--brand-purple)" size={60} stroke={7} label="Verbal" />
                  <ProgressRing value={88} size={48} stroke={6} label="English" />
                </div>
                <div className="space-y-3">
                  <Progress value={68} aria-label="Sample progress" />
                  <Progress value={45} indicatorClassName="bg-brand-teal" aria-label="Sample progress" />
                  <Progress value={22} indicatorClassName="bg-brand-purple" aria-label="Sample progress" />
                </div>
                <div className="flex items-center gap-3">
                  <Skeleton className="size-10 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3 w-2/3" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </Section>

        {/* DASHBOARD PATTERNS */}
        <Section id="dashboard" title="Dashboard patterns" description="Student tone: brighter hero, big targets, celebration. Parent/Admin tone: white cards, dense data.">
          <div className="flex items-center gap-2">
            <SampleDataBadge />
            <span className="text-xs text-muted-foreground">Everything below is illustrative design data.</span>
          </div>

          {/* Student hero */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="bg-brand-gradient relative overflow-hidden rounded-3xl p-6 text-white shadow-glow lg:col-span-2">
              <div className="absolute -top-16 -right-10 size-56 rounded-full bg-white/10" aria-hidden />
              <div className="absolute -bottom-20 right-24 size-40 rounded-full bg-brand-teal/30 blur-2xl" aria-hidden />
              <p className="text-sm font-medium text-white/80">Good afternoon</p>
              <h3 className="mt-1 text-3xl font-extrabold text-white">Hello, Amira 👋</h3>
              <p className="mt-1 text-white/85">You&apos;re 2 activities away from today&apos;s target.</p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
                  <Flame className="size-6 text-amber-300" />
                  <div>
                    <p className="text-xs text-white/75">Learning streak</p>
                    <p className="font-bold">6 days</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
                  <Target className="size-6 text-teal-200" />
                  <div>
                    <p className="text-xs text-white/75">Daily target</p>
                    <p className="font-bold">3 / 5 activities</p>
                  </div>
                </div>
                <Button size="lg" className="ml-auto bg-white text-primary hover:bg-white/90">
                  Continue learning <ArrowRight data-icon="inline-end" />
                </Button>
              </div>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Achievements</CardTitle>
                <CardDescription>Recently earned</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-3">
                {[
                  { icon: Star, label: "First 100", cls: "bg-brand-amber/15 text-[#b45309]" },
                  { icon: Trophy, label: "Mock star", cls: "bg-brand-purple/15 text-brand-purple" },
                  { icon: BookOpenCheck, label: "Topic master", cls: "bg-brand-teal/15 text-[#0f766e]" },
                ].map(({ icon: Icon, label, cls }) => (
                  <div key={label} className="flex flex-col items-center gap-2 text-center">
                    <span className={`grid size-14 place-items-center rounded-2xl ${cls}`}>
                      <Icon className="size-7" />
                    </span>
                    <span className="text-xs font-medium">{label}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Stat row */}
          <div className="grid gap-5 md:grid-cols-3">
            <StatCard label="Topics completed" value="17 / 34" visual={<ProgressRing value={50} size={56} stroke={7} />} />
            <StatCard label="Learning time" value="32" suffix="hrs this month" icon={Clock} trend={12} />
            <StatCard
              label="Average quiz score"
              value="88%"
              icon={Trophy}
              iconClassName="bg-brand-amber/15 text-[#b45309]"
              trend={4}
            />
          </div>

          {/* Subject cards */}
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {SAMPLE_SUBJECTS.map((s) => (
              <SubjectCard key={s.name} {...s} href="#dashboard" />
            ))}
          </div>

          {/* Tasks */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="size-4 text-primary" /> Upcoming study tasks
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              {SAMPLE_TASKS.map((t) => {
                const theme = SUBJECT_THEMES[t.theme as keyof typeof SUBJECT_THEMES];
                return (
                  <div key={t.title} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                    <ProgressRing value={t.progress} size={44} stroke={5} color={theme.color} label={t.title}>
                      <span className="text-[0.65rem]">{t.progress}%</span>
                    </ProgressRing>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{t.title}</p>
                      <p className="text-xs text-muted-foreground">{t.subject}</p>
                    </div>
                    <Badge variant={t.due === "Today" ? "warning" : "outline"}>Due {t.due}</Badge>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </Section>

        {/* CHARTS */}
        <Section id="charts" title="Charts" description="Recharts in brand colours: soft gridlines, rounded tooltips, no chart junk.">
          <Card>
            <CardHeader>
              <CardTitle>Learning activity</CardTitle>
              <CardDescription>Minutes studied and questions answered this week</CardDescription>
            </CardHeader>
            <CardContent>
              <ActivityChart
                data={SAMPLE_ACTIVITY}
                xKey="day"
                series={[
                  { key: "minutes", label: "Minutes", color: "#2563EB" },
                  { key: "questions", label: "Questions", color: "#14B8A6" },
                ]}
              />
            </CardContent>
          </Card>
        </Section>

        <Separator />
        <footer className="flex flex-wrap items-center justify-between gap-3 pb-6 text-sm text-muted-foreground">
          <Logo size="sm" />
          <span>Design reference for Elevate developers. Not linked from the product.</span>
        </footer>
      </main>
    </div>
  );
}
