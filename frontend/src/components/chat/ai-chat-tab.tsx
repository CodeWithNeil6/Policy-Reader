"use client";

import React, { useEffect, useRef, useState } from "react";
import { FileSearch, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SUGGESTED_CHAT_QUESTIONS } from "@/lib/demo-data";
import type { ChatMessage } from "@/types/policy-reader";

interface AiChatTabProps {
  documentTitle: string;
  messages: ChatMessage[];
  prefilledPrompt?: string;
  onClearPrefill?: () => void;
  onSendMessage: (question: string) => Promise<void>;
  onJumpToCitation: (pageNumber: number, clauseId?: string) => void;
}

export function AiChatTab({
  documentTitle,
  messages,
  prefilledPrompt,
  onClearPrefill,
  onSendMessage,
  onJumpToCitation,
}: AiChatTabProps) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefilledPrompt) {
      setInput(prefilledPrompt);
      onClearPrefill?.();
    }
  }, [prefilledPrompt, onClearPrefill]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const submitQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError("");
    setInput("");
    try {
      await onSendMessage(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message. Please retry.");
      setInput(trimmed);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md h-full">
      {/* Document Isolation Header */}
      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs flex items-center justify-between gap-gutter-sm flex-wrap">
        <span className="font-mono text-mono-sm text-light-on-surface-variant">
          ISOLATED CHAT CONTEXT · {documentTitle}
        </span>
        <span className="font-mono text-mono-xs text-success">SOURCE-CITED ANSWERS ONLY</span>
      </div>

      {/* Suggested Questions */}
      <div className="flex flex-wrap gap-gutter-xs">
        {SUGGESTED_CHAT_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => submitQuestion(q)}
            className="px-gutter-sm py-1 rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Messages */}
      <div className="flex-1 flex flex-col gap-gutter-md min-h-[220px]">
        {messages.length === 0 ? (
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-lg text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              Ask any question about this document. Policy Reader searches only this document and cites supporting pages and clauses.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.role === "user") {
              return (
                <div
                  key={msg.id}
                  className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
                >
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    YOU ASKED
                  </span>
                  <p className="font-body text-body-md text-light-on-surface">{msg.content}</p>
                </div>
              );
            }

            const badgeVariant =
              msg.verificationLabel === "Verified document fact"
                ? "success"
                : msg.verificationLabel === "Insufficient evidence"
                  ? "warning"
                  : "info";

            return (
              <div
                key={msg.id}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
              >
                <div className="flex items-center justify-between flex-wrap gap-gutter-sm">
                  <Badge variant={badgeVariant}>
                    {msg.verificationLabel || "Verified document fact"}
                  </Badge>

                  {msg.citations && msg.citations.length > 0 && (
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      {msg.citations.map((c, idx) => (
                        <button
                          key={`${c.pageNumber}-${idx}`}
                          type="button"
                          onClick={() => onJumpToCitation(c.pageNumber, c.clauseId)}
                          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-mono text-mono-sm hover:bg-light-surface-variant"
                        >
                          <FileSearch className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            Source: Page {c.pageNumber}, {c.clauseReference}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <p className="font-body text-body-md text-light-on-surface text-pretty">
                  {msg.content}
                </p>

                {msg.followUpQuestions && msg.followUpQuestions.length > 0 && (
                  <div className="pt-gutter-xs border-t border-light-outline-variant flex flex-wrap items-center gap-gutter-xs">
                    <span className="font-mono text-mono-xs text-light-on-surface-variant">
                      FOLLOW-UP:
                    </span>
                    {msg.followUpQuestions.map((fq) => (
                      <button
                        key={fq}
                        type="button"
                        disabled={sending}
                        onClick={() => submitQuestion(fq)}
                        className="px-gutter-sm py-0.5 rounded-full border border-light-outline-variant font-body text-body-sm text-light-primary hover:bg-light-surface-container"
                      >
                        {fq}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}

        {sending && (
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center gap-gutter-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-light-primary pulse-subtle" />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Verifying answer against source clauses...
            </span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md bg-light-error-container px-gutter-md py-gutter-xs font-body text-body-sm text-light-on-error-container"
        >
          {error}
        </div>
      )}

      {/* Chat Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(input);
        }}
        className="pt-gutter-sm border-t border-light-outline-variant flex items-center gap-gutter-sm"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question about this document..."
          aria-label="Ask a question about this document"
          className="flex-1 min-w-0 px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary"
        />
        <Button type="submit" disabled={!input.trim() || sending}>
          <Send className="w-4 h-4" aria-hidden="true" />
          <span>Ask</span>
        </Button>
      </form>
    </div>
  );
}
