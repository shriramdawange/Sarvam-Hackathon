import { redirect } from "next/navigation";
import { getCurrentUser, createSupabaseServerClient } from "@/lib/supabase/server";
import { getConversations } from "@/lib/actions/assistant";
import { isSarvamConfigured } from "@/lib/config";
import { PageHeader } from "@/components/page-header";
import { AssistantChat } from "@/components/assistant/assistant-chat";
import type { AiConversation, AiMessage } from "@/types/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI Assistant" };

export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const requested = Array.isArray(params.c) ? params.c[0] : params.c;
  const conversations = (await getConversations()) as AiConversation[];
  const active = conversations.find((c) => c.id === requested) ?? null;

  let messages: AiMessage[] = [];
  if (active) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("ai_messages")
      .select("id, conversation_id, user_id, role, content, created_at")
      .eq("conversation_id", active.id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(200);
    messages = ((data ?? []) as Omit<AiMessage, "tool_calls">[]).map((message) => ({ ...message, tool_calls: null }));
  }

  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[520px] flex-col gap-4 animate-fade-in lg:h-[calc(100dvh-5.5rem)]">
      <PageHeader
        title="AI financial companion"
        description="Get clear answers from your recorded finances. You stay in control—nothing changes until you approve it."
        className="mb-0"
      />
      <AssistantChat
        conversations={conversations}
        activeId={active?.id ?? null}
        initialMessages={messages}
        sarvamEnabled={isSarvamConfigured()}
      />
    </div>
  );
}
