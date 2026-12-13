import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MdArrowForward, MdAutoAwesome, MdClose, MdSend } from "react-icons/md";

type ChatMessage = {
  role: "assistant" | "visitor";
  text: string;
  action?: { href: string; label: string };
};


const quickQuestions = [
  "What properties are available?",
  "I want to submit a property",
  "Can you help with legal guidance?",
];

export default function ChatWindow({ onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hello! I’m the V9 AI assistant. What can I help you with today?",
    },
  ]);
  const [question, setQuestion] = useState("");
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendMessage(message: string) {
    const trimmed = message.trim();
    if (!trimmed || isSending) return;
    const conversation = [...messages, { role: "visitor" as const, text: trimmed }];
    setMessages(conversation);
    setQuestion("");
    setIsSending(true);

    try {
      const response = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: conversation.slice(-12).map((item) => ({
            role: item.role === "visitor" ? "user" : "assistant",
            content: item.text,
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessages((current) => [...current, {
          role: "assistant",
          text: result.detail || "The AI assistant is temporarily unavailable.",
          action: { href: "/contact", label: "Contact V9 Properties" },
        }]);
        return;
      }
      if (typeof result.reply !== "string" || !result.reply.trim()) {
        throw new Error("The AI assistant returned an empty response.");
      }
      setMessages((current) => [...current, { role: "assistant", text: result.reply.trim(), action: result.action }]);
    } catch (error) {
      setMessages((current) => [...current, {
        role: "assistant",
        text: error instanceof Error ? error.message : "The AI assistant is temporarily unavailable.",
        action: { href: "/contact", label: "Contact V9 Properties" },
      }]);
    } finally {
      setIsSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(question);
  }

  return (
    <section
      className="assistant-panel"
      id="v9-assistant-panel"
      role="dialog"
      aria-modal="false"
      aria-label="V9 AI Assistant"
    >
      <header className="assistant-header">
        <div className="assistant-avatar"><MdAutoAwesome /></div>
        <div className="assistant-header-copy">
          <strong>V9 AI Assistant</strong>
          <span><i /> OpenAI-powered property support</span>
        </div>
        <button type="button" className="assistant-close" onClick={onClose} aria-label="Close assistant">
          <MdClose />
        </button>
      </header>

      <div className="assistant-messages" aria-live="polite">
        <p className="assistant-date">A helpful place to start</p>
        {messages.map((message, index) => (
          <div className={`assistant-message ${message.role}`} key={`${index}-${message.role}`}>
            <p>{message.text}</p>
            {message.action && (
              <Link href={message.action.href} className="assistant-action">
                {message.action.label}<MdArrowForward />
              </Link>
            )}
          </div>
        ))}
        {messages.length === 1 && (
          <div className="assistant-quick-questions">
            {quickQuestions.map((item) => (
              <button type="button" key={item} disabled={isSending} onClick={() => void sendMessage(item)}>{item}</button>
            ))}
          </div>
        )}
        {isSending && <div className="assistant-typing" role="status">Thinking...</div>}
        <div ref={messagesEndRef} />
      </div>

      <form className="assistant-composer" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="assistant-question">Ask about buying, selling, or services</label>
        <input
          id="assistant-question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask about Mysuru properties..."
          autoComplete="off"
          disabled={isSending}
        />
        <button type="submit" disabled={!question.trim() || isSending} aria-label="Send message">
          <MdSend />
        </button>
      </form>
      <p className="assistant-disclaimer">Messages are sent to OpenAI. Don’t share sensitive details.</p>
    </section>
  );
}
