import { FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/**
 * Marks UI that is showing sample data because the feature is not yet wired
 * to the database. Remove when the real data source is connected.
 */
export function SampleDataBadge({ className }: { className?: string }) {
  return (
    <Badge variant="warning" className={className} title="This section shows sample data until it is connected to the database.">
      <FlaskConical data-icon="inline-start" aria-hidden />
      Sample data
    </Badge>
  );
}
