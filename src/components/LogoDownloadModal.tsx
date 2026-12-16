import { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, X } from 'lucide-react';
import { AmuleyLogo } from './AmuleyLogo';
import { generateAmuleyEpsContent } from '../utils/logoExport';

interface LogoDownloadModalProps {
  open: boolean;
  onClose: () => void;
}

export function LogoDownloadModal({ open, onClose }: LogoDownloadModalProps) {
  const [copiedFormat, setCopiedFormat] = useState<'svg' | 'eps' | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopySvg = async () => {
    try {
      const res = await fetch('/amuley-logo.svg', { cache: 'no-store' });
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setCopiedFormat('svg');
      setTimeout(() => setCopiedFormat(null), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleCopyEps = async () => {
    try {
      const eps = generateAmuleyEpsContent();
      await navigator.clipboard.writeText(eps);
      setCopiedFormat('eps');
      setTimeout(() => setCopiedFormat(null), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-[2000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logo-download-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full p-6 space-y-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <AmuleyLogo className="w-12 h-12 shrink-0" alt="Emblema Amuley" />
            <div>
              <h2
                id="logo-download-title"
                className="font-display text-lg font-bold text-zinc-900"
              >
                Descargar Logo AMULEY
              </h2>
              <p className="text-xs text-zinc-600">
                Emblema vectorial listo para web, señalética e imprenta.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href="/amuley-logo.svg"
            download="amuley-logo.svg"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-xl transition-colors"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Descargar SVG</span>
          </a>

          <a
            href="/amuley-logo.eps"
            download="amuley-logo.eps"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-zinc-900 bg-zinc-100 hover:bg-zinc-200 border border-zinc-300 rounded-xl transition-colors"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Descargar EPS</span>
          </a>
        </div>

        <div className="rounded-xl bg-[#F8F9FA] border border-zinc-200 p-4 space-y-3">
          <p className="text-xs font-medium text-zinc-700">
            ¿Tu navegador bloquea descargas dentro de la vista previa?
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href="/amuley-logo.svg"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Abrir SVG</span>
            </a>
            <a
              href="/amuley-logo.eps"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Abrir EPS</span>
            </a>
            <button
              type="button"
              onClick={() => void handleCopySvg()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg cursor-pointer"
            >
              {copiedFormat === 'svg' ? (
                <Check className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedFormat === 'svg' ? 'SVG copiado' : 'Copiar SVG'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyEps()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg cursor-pointer"
            >
              {copiedFormat === 'eps' ? (
                <Check className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedFormat === 'eps' ? 'EPS copiado' : 'Copiar EPS'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
