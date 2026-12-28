import { KiboApp } from "@/components/kibo/KiboApp";
import { getBrainSnapshot } from "@/lib/kibo2/brain-service";
import { getFullCompanionSnapshot } from "@/lib/kibo/server-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [initialSnapshot, initialBrain] = await Promise.all([
    getFullCompanionSnapshot(),
    getBrainSnapshot(),
  ]);
  return <KiboApp initialSnapshot={initialSnapshot} initialBrain={initialBrain} />;
}
