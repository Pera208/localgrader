import React, { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';

interface StatementModalProps {
  problemId: string;
  title: string;
  open: boolean;
  onClose: () => void;
}

export const StatementModal: React.FC<StatementModalProps> = ({
  problemId,
  title,
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const pdfUrl = `/api/problems/${encodeURIComponent(problemId)}/statement`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="statement-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#ededed]/[0.1] bg-[#19191b] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#ededed]/[0.08] px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="statement-modal-title"
              className="truncate text-[15px] font-medium text-[#ededed]"
            >
              {title}
            </h2>
            <p className="font-mono text-[12px] text-[#85858b]">{problemId}/statement.pdf</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#ededed]/[0.08] bg-[#232325] px-3 text-[12px] font-medium text-[#ededed] transition-colors hover:bg-[#2c2c2f] whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#a1a1a6]" strokeWidth={1.5} />
              <span>Open in new tab</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close statement viewer"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#85858b] transition-colors hover:bg-[#232325] hover:text-[#ededed]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-[#0f0f10]">
          <iframe
            src={pdfUrl}
            title={`Problem statement PDF for ${problemId}`}
            className="h-full w-full border-0"
          />
        </div>
      </div>
    </div>
  );
};
