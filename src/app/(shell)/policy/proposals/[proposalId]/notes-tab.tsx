'use client';

import { useState, useEffect, useRef } from 'react';
import { NotebookPen, Clock } from 'lucide-react';

// ─── Per-proposal notes store (module-level, survives tab switches) ───────────
const _notesStore = new Map<string, { text: string; updatedAt: string }>();

// ─── Notes tab ────────────────────────────────────────────────────────────────

export function NotesTab({ proposalId }: { proposalId: string }) {
  const stored = _notesStore.get(proposalId);
  const [text, setText] = useState(stored?.text ?? '');
  const [updatedAt, setUpdatedAt] = useState<string | undefined>(stored?.updatedAt);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea to content
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);
    const ts = new Date().toISOString();
    _notesStore.set(proposalId, { text: val, updatedAt: ts });
    setUpdatedAt(ts);
  };

  const fmtTs = (iso: string) =>
    new Date(iso).toLocaleString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="px-8 py-8">
        {/* Header */}
        <div className="flex items-center gap-2 mb-6">
          <NotebookPen className="size-4 text-muted-foreground/50" />
          <h1 className="text-body font-semibold text-foreground">Notes</h1>
          {updatedAt && (
            <span className="ml-auto flex items-center gap-1 text-caption-sm text-muted-foreground/40">
              <Clock className="size-3" />
              Saved {fmtTs(updatedAt)}
            </span>
          )}
        </div>

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={text}
          onChange={handleChange}
          placeholder="Start writing…"
          className="w-full resize-none outline-none bg-transparent text-body text-foreground placeholder:text-muted-foreground/30 leading-relaxed min-h-[60vh]"
          spellCheck
        />
      </div>
    </div>
  );
}
