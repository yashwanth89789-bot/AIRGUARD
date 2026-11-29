import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, MapPin, Send, X } from 'lucide-react';
import type { CityEnvironmentalSnapshot, GroundingPlaceSource } from '../types/airguard';
import { isSafeHttpUrl, postJsonWithRetry } from '../utils/apiClient';

interface AIChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  snapshot: CityEnvironmentalSnapshot | null;
  initialPrompt: string | null;
  onClearInitialPrompt: () => void;
  authToken: string | null;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  groundingSources?: GroundingPlaceSource[];
}

const STARTER_PROMPTS = [
  'Is it safe to go jogging today?',
  'Should I open my windows right now?',
  'How can I make my bedroom cleaner?',
  'Is taking a metro better than using my car?',
  'What should my family do during severe smog?',
  'Why is my neighborhood more polluted?',
];

export const AIChatDrawer: React.FC<AIChatDrawerProps> = ({
  isOpen,
  onClose,
  snapshot,
  initialPrompt,
  onClearInitialPrompt,
  authToken,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || !snapshot || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const result = await postJsonWithRetry<{
        reply: string;
        groundingSources?: GroundingPlaceSource[];
      }>(
        '/api/ai/chat',
        {
          question: trimmed,
          cityId: snapshot.cityId,
          lat: snapshot.lat,
          lng: snapshot.lng,
          history: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        },
        { headers, timeoutMs: 25000, retries: 1 }
      );

      if (!result.ok || !result.data) {
        setError(result.error || 'AI Assistant could not respond right now.');
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: result.data!.reply,
            groundingSources: Array.isArray(result.data!.groundingSources)
              ? result.data!.groundingSources
              : undefined,
          },
        ]);
      }
    } finally {
      setLoading(false);
    }
  };

  const sendQuestionRef = useRef(sendQuestion);
  sendQuestionRef.current = sendQuestion;

  useEffect(() => {
    if (isOpen && initialPrompt && snapshot) {
      const p = initialPrompt;
      onClearInitialPrompt();
      void sendQuestionRef.current(p);
    }
  }, [isOpen, initialPrompt, snapshot, onClearInitialPrompt]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-chat-title"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-slate-800 bg-[#0B1018]">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 id="ai-chat-title" className="font-display text-base font-semibold text-white">
              AIRGUARD Survival Assistant
            </h2>
            <p className="text-xs text-slate-400">
              {snapshot
                ? `Grounded in ${snapshot.cityName} · AQI ${snapshot.pollutants.aqi} · PM2.5 ${snapshot.pollutants.pm25} µg/m³`
                : 'Loading live atmospheric context...'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.length === 0 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-300 leading-relaxed">
                Ask any practical question about today’s air quality, indoor ventilation, commuting, or protecting vulnerable family members.
              </p>
              <div className="grid gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendQuestion(prompt)}
                    className="rounded-lg border border-slate-800 bg-[#0F1622] px-3.5 py-2.5 text-left text-xs text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                m.role === 'user'
                  ? 'ml-8 bg-cyan-500/15 border border-cyan-500/30 text-cyan-50'
                  : 'mr-4 bg-[#0F1622] border border-slate-800 text-slate-200'
              }`}
            >
              <div className="mb-1 text-[11px] font-medium text-slate-400">
                {m.role === 'user' ? 'You' : `AIRGUARD AI · ${snapshot?.cityName || 'City Intelligence'}`}
              </div>
              <div>{m.content}</div>
              {m.groundingSources && m.groundingSources.some((src) => isSafeHttpUrl(src.uri)) && (
                <div className="mt-3 border-t border-slate-800/80 pt-2.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-cyan-300">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    <span>Google Maps Grounded Sources</span>
                  </div>
                  <div className="grid gap-1.5">
                    {m.groundingSources
                      .filter((src) => isSafeHttpUrl(src.uri))
                      .map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-[#080C12] px-2.5 py-2 text-xs text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-medium truncate">{src.title}</div>
                            {src.reviewSnippets?.[0] && (
                              <div className="mt-0.5 text-[11px] text-slate-400 line-clamp-1">
                                “{src.reviewSnippets[0]}”
                              </div>
                            )}
                          </div>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-cyan-400 mt-0.5" aria-hidden="true" />
                        </a>
                      ))}
                  </div>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="mr-4 rounded-xl border border-slate-800 bg-[#0F1622] px-4 py-3 text-xs text-slate-400">
              Analyzing atmospheric telemetry and household profiles...
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200" role="alert">
              {error}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="border-t border-slate-800 p-4 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about jogging, windows, purifiers, or routes..."
            aria-label="Ask AIRGUARD AI a question"
            className="flex-1 rounded-lg border border-slate-700 bg-[#080C12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="inline-flex items-center justify-center rounded-lg bg-cyan-400 p-2.5 text-slate-950 hover:bg-cyan-300 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
