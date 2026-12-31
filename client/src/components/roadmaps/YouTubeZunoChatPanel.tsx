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
  compactHeader?: boolean;
  className?: string;
}

export function YouTubeZunoChatPanel({
  roadmapId,
  roadmapTitle,
  activeVideoTitle,
  enabled = true,
  compactHeader = false,
  className,
}: YouTubeZunoChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const generationRef = useRef(0);
  useEffect(() => {
    generationRef.current += 1;
    setMessages([]);
    setConversationId(undefined);
    setLoading(false);
    setError(null);
    return () => { generationRef.current += 1; };
  }, [roadmapId, activeVideoTitle]);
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
    `Summarize the main takeaways from "${contextLabel}".`,
    `Give me 3 quick practice questions on "${contextLabel}".`,
  ];

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || loading || !enabled) return;

    const generation = generationRef.current;
    setError(null);
    setMessages((prev) => [...prev, { role: 'USER', content: text }]);
    if (!promptText) setInput('');
    setLoading(true);

    try {
      const messagePayload = activeVideoTitle
        ? `[Video title: "${activeVideoTitle}". No transcript or video content is available. Do not claim to have watched or summarized the video. Clearly state that any explanation is general and based only on the title.] ${text}`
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
      if (generation !== generationRef.current) return;
      setConversationId(res.conversationId);
      setMessages((prev) => [
        ...prev,
        { role: 'ASSISTANT', content: res.assistantMessage.content },
      ]);
    } catch (err) {
      if (generation !== generationRef.current) return;
      setError(
        err instanceof Error ? err.message : 'Zuno AI is unavailable right now. Please try again.',
      );
    } finally {
      if (generation === generationRef.current) setLoading(false);
    }
  };
  handleSendRef.current = handleSend;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSend();
  };

  const handleClear = () => {
    generationRef.current += 1;
    setLoading(false);
    setMessages([]);
    setConversationId(undefined);
    setError(null);
  };

  return (
    <section
      aria-label="Zuno AI Chat"
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-soft',
        className,
      )}
    >
      {/* Header */}
      <div
        className={cn(
          'flex shrink-0 items-center justify-between gap-2 border-b border-[var(--rc-border)] px-3',
          compactHeader ? 'bg-[var(--rc-bg-secondary)] py-2' : 'bg-[var(--rc-bg-secondary)] py-2',
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          {!compactHeader && (
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--rc-button)] text-[var(--rc-button-text)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            {!compactHeader && (
              <p className="truncate text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]">
                Zuno AI
              </p>
            )}
            <p className={cn('truncate text-[var(--rc-text-secondary)]', compactHeader ? 'text-[11px] font-medium' : 'text-[10px]')}>
              {activeVideoTitle ? `Context: ${activeVideoTitle}` : 'Video study assistant'}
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
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          <a
            href="/ai"
            className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[var(--rc-primary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary-hover)]"
          >
            Full
          </a>
        </div>
      </div>

      {activeVideoTitle && <p className="px-3 py-1 text-xs text-[var(--rc-text-secondary)]">Video transcript unavailable. Answers are general explanations based on the title, not verified summaries.</p>}
      {/* Messages Area */}
      {!enabled ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 px-4 text-center">
          <Sparkles className="h-5 w-5 text-[var(--rc-primary)]" aria-hidden="true" />
          <p className="text-xs text-[var(--rc-text-secondary)]">
            Sign in to chat with Zuno AI while watching this video.
          </p>
          <a
            href="/login"
            className="inline-flex items-center rounded-lg bg-[var(--rc-button)] px-3 py-1.5 text-[11px] font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
          >
            Sign in
          </a>
        </div>
      ) : (
        <>
          <div
            aria-live="polite"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3"
          >
            {messages.length === 0 ? (
              <div className="space-y-2 py-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--rc-text)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--rc-primary)]" aria-hidden="true" />
                  <span>Ask Zuno about this lesson</span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--rc-text-secondary)]">
                  Get instant explanations, summaries, or practice questions without leaving the video.
                </p>
                <div className="space-y-1.5 pt-1">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void handleSend(suggestion)}
                      className="block w-full rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-2 text-left text-xs leading-snug text-[var(--rc-text)] transition-colors hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)]"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={cn(
                    'rounded-xl px-3 py-2 text-xs leading-relaxed break-words',
                    msg.role === 'USER'
                      ? 'ml-6 whitespace-pre-wrap bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                      : 'mr-2 border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text)]',
                  )}
                >
                  {msg.role === 'ASSISTANT' ? (
                    <div className="space-y-1.5">
                      <MarkdownRenderer content={msg.content} className="text-xs leading-relaxed" />
                      <div className="flex justify-end border-t border-[var(--rc-border)] pt-1">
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
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--rc-text-secondary)] transition hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-[var(--rc-success)]" />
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
              <div className="mr-6 inline-flex items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 py-1.5 text-[11px] text-[var(--rc-text-secondary)]">
                <Loader2 className="h-3 w-3 animate-spin text-[var(--rc-primary)]" aria-hidden="true" />
                <span>Zuno AI is thinking…</span>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-2.5 py-1.5 text-[11px] text-[var(--rc-danger-text)]"
              >
                {error}
              </p>
            )}
            <div ref={endRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 items-center gap-2 border-t border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-2.5"
          >
            <input
              type="text"
              aria-label="Ask Zuno AI"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Zuno AI about this lesson…"
              disabled={loading}
              className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 text-xs text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] focus:border-[var(--rc-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--rc-primary)] disabled:opacity-50"
            />
            <button
              type="submit"
              aria-label="Send message to Zuno AI"
              disabled={loading || !input.trim()}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--rc-button)] text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </>
      )}
    </section>
  );
}
