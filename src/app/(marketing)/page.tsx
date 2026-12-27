import { Hero } from "@/components/marketing/hero";
import { SubjectsSection } from "@/components/marketing/subjects-section";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { AudienceSection } from "@/components/marketing/audience-section";
import { SafetySection } from "@/components/marketing/safety-section";
import { FaqSection } from "@/components/marketing/faq-section";
import { CtaSection } from "@/components/marketing/cta-section";

export default function HomePage() {
  return (
    <>
      <Hero />
      <SubjectsSection />
      <HowItWorks />
      <AudienceSection />
      <SafetySection />
      <FaqSection />
      <CtaSection />
    </>
  );
}
