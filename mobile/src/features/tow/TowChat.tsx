import { useCallback } from "react";
import { ThreadPage } from "../../components/manage/Thread";
import { useL } from "../../core/hooks/useL";
import type { Message } from "../provider/api";
import { jobChat } from "./dispatchService";

type Chat = Awaited<ReturnType<typeof jobChat.list>>;
const noReadReceipt = async () => undefined;
const messagesFrom = (chat: Chat): Message[] => chat.messages.map(m => ({
  id: m.id, from: m.from === "CUSTOMER" ? "ADMIN" : "PROVIDER",
  author: "", body: m.body, at: m.at, attachments: [],
}));

export function TowChat({ base, other, readOnly = false }: { base: string; other: string; readOnly?: boolean }) {
  const { t } = useL();
  const load = useCallback(async () => {
    const chat = await jobChat.list(base);
    return { messages: messagesFrom(chat), unread: 0, canPost: chat.canPost, finished: chat.finished };
  }, [base]);
  const send = useCallback(async (body: string) => {
    await jobChat.send(base, body);
    return messagesFrom(await jobChat.list(base));
  }, [base]);
  return <ThreadPage title={t("Job conversation", "محادثة المهمة")} line={other}
    mine="ADMIN" names={{ me: readOnly ? t("Customer", "الزبون") : t("You", "أنت"), other }}
    load={load} markRead={noReadReceipt} send={send} attachments={false} pollMs={4000}
    finishedNote={t("This job is finished.", "انتهت هذه المهمة.")}
    unavailableNote={readOnly ? t("This conversation is read-only.", "هذه المحادثة للقراءة فقط.") : undefined} />;
}
