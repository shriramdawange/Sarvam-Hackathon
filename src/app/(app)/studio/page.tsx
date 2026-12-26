import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { ContentStudio } from "@/components/studio/content-studio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Content Studio" };

export default async function StudioPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title="Content Studio"
        description="Turn a financial explainer or product demo into multilingual audio and video with Sarvam dubbing."
      />
      <ContentStudio />
    </div>
  );
}
