import { Check, Copy, Loader2, Send, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiRequest } from '../../lib/api';
import { cn } from '../../lib/utils';
import { MarkdownRenderer } from '../ui/markdown-renderer';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ChatMessage {
  role: 'USER' | 'ASSISTANT';
  content: string;
}

interface YouTubeZunoChatPanelProps {
  roadmapId: string;
  roadmapTitle: string;
  activeVideoTitle?: string;
  enabled?: boolean;
  className?: string;
}

export function YouTubeZunoChatPanel({
  roadmapId,
  roadmapTitle,
  activeVideoTitle,
  enabled = true,
  className,
}: YouTubeZunoChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const handleSendRef = useRef<(promptText?: string) => Promise<void>>(async () => {});

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [messages, loading]);

  useEffect(() => {
    const onExternalAsk = (event: Event) => {
      const prompt = (event as CustomEvent<{ prompt?: string }>).detail?.prompt?.trim();
      if (prompt) {
        void handleSendRef.current(prompt);
      }
    };
    window.addEventListener('roadcode:zuno-ask', onExternalAsk);
    return () => window.removeEventListener('roadcode:zuno-ask', onExternalAsk);
  }, []);

  const contextLabel = activeVideoTitle || roadmapTitle;

  const suggestions = [
    `Explain the key concepts of "${contextLabel}" simply.`,
    `Give me 3 quick practice questions on "${contextLabel}".`,
  ];

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || loading || !enabled) return;

    setError(null);
    setMessages((prev) => [...prev, { role: 'USER', content: text }]);
    if (!promptText) setInput('');
    setLoading(true);

    try {
      const messagePayload = activeVideoTitle
        ? `[Watching video: "${activeVideoTitle}"] ${text}`
        : text;
      const res = await apiRequest<{
        conversationId: string;
        assistantMessage: { content: string };
      }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          roadmapId: UUID_REGEX.test(roadmapId) ? roadmapId : undefined,
          message: messagePayload,
        }),
      });
      setConversationId(res.conversationId);
      setMessages((prev) => [
        ...prev,
        { role: 'ASSISTANT', content: res.assistantMessage.content },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Zuno AI is unavailable right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };
  handleSendRef.current = handleSend;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSend();
  };

  const handleClear = () => {
    setMessages([]);
    setConversationId(undefined);
    setError(null);
  };

  return (
    <section
      aria-label="Zuno AI Chat"
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-navy-900 shadow-soft dark:border-slate-800 dark:bg-slate-950/95 dark:text-slate-100',
        className,
      )}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg roadcode-gradient-bg text-white">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold uppercase tracking-wider text-navy-900 dark:text-slate-100">
              Zuno AI
            </p>
            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
              {activeVideoTitle ? `Ask about: ${activeVideoTitle}` : 'Video study assistant'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear Zuno AI chat"
              title="New chat"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200 hover:text-navy-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          <a
            href="/ai"
            className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:text-blue-400 dark:hover:bg-blue-500/15 dark:hover:text-blue-300"
          >
            Full
          </a>
        </div>
      </div>

      {/* Messages Area */}
      {!enabled ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 px-4 text-center">
          <Sparkles className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Sign in to chat with Zuno AI while watching this video.
          </p>
          <a
            href="/login"
            className="inline-flex items-center rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-blue-500"
          >
            Sign in
          </a>
        </div>
      ) : (
        <>
          <div
            aria-live="polite"
            className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-2.5"
          >
            {messages.length === 0 ? (
              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ask doubts while watching without leaving the player:
                </p>
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void handleSend(suggestion)}
                    className="block w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] leading-snug text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50/60 hover:text-navy-900 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:bg-slate-800/90 dark:hover:text-white"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={cn(
                    'rounded-xl px-3 py-2 text-xs leading-relaxed break-words',
                    msg.role === 'USER'
                      ? 'ml-6 whitespace-pre-wrap bg-blue-600 text-white'
                      : 'mr-2 border border-slate-200 bg-slate-50/90 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100',
                  )}
                >
                  {msg.role === 'ASSISTANT' ? (
                    <div className="space-y-1.5">
                      <MarkdownRenderer content={msg.content} className="text-xs leading-relaxed" />
                      <div className="flex justify-end border-t border-slate-200/70 pt-1 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(msg.content);
                              setCopiedIdx(idx);
                              setTimeout(() => setCopiedIdx((c) => (c === idx ? null : c)), 1500);
                            } catch {
                              // Clipboard unavailable
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 transition hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    msg.content
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="mr-6 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                <Loader2 className="h-3 w-3 animate-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>Zuno AI is thinking…</span>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
              >
                {error}
              </p>
            )}
            <div ref={endRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 items-center gap-1.5 border-t border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900/90"
          >
            <input
              type="text"
              aria-label="Ask Zuno AI"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Zuno AI…"
              disabled={loading}
              className="h-8 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-navy-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-blue-500/30"
            />
            <button
              type="submit"
              aria-label="Send message to Zuno AI"
              disabled={loading || !input.trim()}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl roadcode-gradient-bg text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </>
      )}
    </section>
  );
}
