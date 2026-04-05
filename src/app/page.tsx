import { Suspense } from "react";
import { GolfDashboard, GolfDashboardSkeleton } from "@/components/GolfDashboard";

export default function Home() {
  return (
    <Suspense fallback={<GolfDashboardSkeleton />}>
      <GolfDashboard />
    </Suspense>
  );
}
