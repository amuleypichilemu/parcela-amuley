import { useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  Compass,
  Cpu,
  Database,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderCheck,
  KeyRound,
  Landmark,
  Layers,
  Lightbulb,
  Printer,
  Rocket,
  Scale,
  ShieldAlert,
  Smartphone,
  Sparkles,
  TrendingUp,
  Youtube,
} from 'lucide-react';
import { AmuleyLogo } from './AmuleyLogo';
import type {
  DocumentoLegalRecord,
  LoteRecord,
  ProjectConfig,
} from '../types/parcela';
import {
  PITCH_AUDIENCE_ORDER,
  PITCH_AUDIENCE_PROFILES,
  PORTAL_COMPARISON_MATRIX,
  computePitchProjectMetrics,
  descargarDossierPitchDeckPDF,
  type PitchAudienceId,
} from '../utils/dossierPitchPdf';
import { formatCLP, formatSquareMeters, formatUF, formatUSD } from '../utils/formatters';
import {
  buildManualOperativoSections,
  descargarManualOperativoPDF,
} from '../utils/manualOperativoPdf';
import {
  canAccessTechnicalManual,
  descargarManualTecnicoDesplieguePDF,
} from '../utils/manualTecnicoPdf';

interface AdminUserSummary {
  email?: string;
  nombre?: string;
  rol?: string | null;
}

interface ManualOperativoTabProps {
  config: ProjectConfig;
  lotes?: LoteRecord[];
  documentosLegales?: DocumentoLegalRecord[];
  ufRate?: number;
  dolarRate?: number;
  adminUser?: AdminUserSummary | null;
}

const SECTION_ICONS: Record<string, typeof BookOpen> = {
  a: KeyRound,
  b: Layers,
  c: FileSpreadsheet,
  d: Compass,
  e: Scale,
  f: FileText,
  g: Sparkles,
  h: Smartphone,
  i: Youtube,
  j: FolderCheck,
};

const PITCH_ICONS: Record<PitchAudienceId, typeof Rocket> = {
  comercial: TrendingUp,
  corfo: Cpu,
  municipal: Landmark,
  franquicia: Building2,
};

export function ManualOperativoTab({
  config,
  lotes = [],
  documentosLegales = [],
  ufRate = 39850,
  dolarRate = 965,
  adminUser,
}: ManualOperativoTabProps) {
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [selectedAudience, setSelectedAudience] = useState<PitchAudienceId>('comercial');
  const [generatingPitchPdf, setGeneratingPitchPdf] = useState(false);
  const [generatingTechPdf, setGeneratingTechPdf] = useState(false);

  const isAdminRole = canAccessTechnicalManual(adminUser);
  const activeProfile = PITCH_AUDIENCE_PROFILES[selectedAudience];
  const todayStr = new Date().toLocaleDateString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const contactEmail =
    config.contact_email ||
    config.contenido_web?.contacto?.email ||
    (config.slug ? `contacto@${config.slug}.cl` : 'contacto@tuproyecto.cl');
  const contactWa = config.whatsapp_number
    ? `+${config.whatsapp_number.replace(/^\+/, '')}`
    : '';
  const manualSections = useMemo(() => buildManualOperativoSections(config), [config]);

  const liveMetrics = useMemo(
    () =>
      computePitchProjectMetrics({
        config,
        lotes,
        documentosLegales,
        ufRate,
        dolarRate,
      }),
    [config, lotes, documentosLegales, ufRate, dolarRate]
  );

  const handleDownloadPdf = async () => {
    setGeneratingPdf(true);
    try {
      await descargarManualOperativoPDF(config);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDownloadPitchPdf = async () => {
    setGeneratingPitchPdf(true);
    try {
      await descargarDossierPitchDeckPDF({
        audienceId: selectedAudience,
        config,
        lotes,
        documentosLegales,
        ufRate,
        dolarRate,
      });
    } finally {
      setGeneratingPitchPdf(false);
    }
  };

  const handlePrintPitchSheet = () => {
    const root = document.documentElement;
    root.setAttribute('data-print-scope', 'amuley-pitch');
    const cleanup = () => {
      root.removeAttribute('data-print-scope');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
    window.setTimeout(cleanup, 1500);
  };

  const handleDownloadTechnicalPdf = async () => {
    if (!isAdminRole) return;
    setGeneratingTechPdf(true);
    try {
      await descargarManualTecnicoDesplieguePDF(config);
    } finally {
      setGeneratingTechPdf(false);
    }
  };

  const scrollToManualSection = (id: string) => {
    const el = document.getElementById(`manual-sec-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6 amuley-print-reset-container">
      {/* Cabecera Manual Operativo */}
      <div className="rounded-xl border border-emerald-200 bg-white p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-xs amuley-print-hide">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>Documentación Interna · Equipo Administrativo y Comercial</span>
          </div>
          <h2 className="font-display text-xl font-bold text-zinc-900">
            Manual Operativo Avanzado del Portal · {config.brand_name}
          </h2>
          <p className="text-xs text-zinc-600 leading-relaxed">
            Guía paso a paso actualizada: Gestión Multi-Proyecto y Marca Blanca (+ Nueva Parcelación,
            selector EDITANDO:, Activo/Borrador, logo R2 y eliminación), 3 vías de planos y superficies
            (CAD .DXF + MultiPolygon, Editor Manual y Cuadro PDF), Estudio Visual IA y galería por
            parcela, Videos YouTube (16:9 / Shorts 9:16) y tours 360°, Carpeta Legal R2 (7 ranuras),
            Postventa y Escrituras (4 fases / 10 hitos) y operación en terreno PWA Offline con GPS.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleDownloadPdf()}
          disabled={generatingPdf}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileDown className="w-4 h-4" aria-hidden="true" />
          <span>
            {generatingPdf
              ? 'Generando Manual PDF...'
              : '📘 Descargar Manual Operativo (PDF)'}
          </span>
        </button>
      </div>

      {/* Generador de Dossier & Pitch Deck Multi-Audiencia */}
      <section
        aria-labelledby="pitch-deck-heading"
        className="rounded-xl border border-zinc-200 bg-white overflow-hidden shadow-xs amuley-print-reset-container"
      >
        <div className="bg-gradient-to-r from-[#1B4332] to-[#2D6A4F] px-6 py-5 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 amuley-print-hide">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
              <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Presentación Ejecutiva Multi-Perfil · PDF e Impresión {config.brand_name}</span>
            </div>
            <h3 id="pitch-deck-heading" className="font-display text-lg font-bold">
              🚀 Dossier &amp; Pitch Deck Estratégico
            </h3>
            <p className="text-xs text-emerald-100 max-w-2xl leading-relaxed">
              Pincha cualquier perfil para desplegar su ficha completa lista para imprimir o descargar en el
              formato oficial A4 de {config.brand_name}.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleDownloadPitchPdf()}
            disabled={generatingPitchPdf}
            data-testid="download-pitch-pdf-btn"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-[#1B4332] bg-white hover:bg-emerald-50 disabled:opacity-60 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-4 h-4" aria-hidden="true" />
            <span>
              {generatingPitchPdf
                ? 'Generando Dossier PDF...'
                : '📄 Descargar Dossier & Pitch Deck (PDF)'}
            </span>
          </button>
        </div>

        <div className="p-6 space-y-5 amuley-print-reset-container">
          {/* Selector de Audiencia */}
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 amuley-print-hide"
            role="tablist"
            aria-label="Selector de audiencia para Pitch Deck"
          >
            {PITCH_AUDIENCE_ORDER.map((audId) => {
              const prof = PITCH_AUDIENCE_PROFILES[audId];
              const Icon = PITCH_ICONS[audId];
              const active = selectedAudience === audId;
              return (
                <button
                  key={audId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedAudience(audId)}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    active
                      ? 'bg-emerald-50 border-[#2D6A4F] ring-1 ring-[#2D6A4F] shadow-xs'
                      : 'bg-zinc-50 border-zinc-200 hover:bg-white hover:border-zinc-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-lg ${
                          active
                            ? 'bg-[#2D6A4F] text-white'
                            : 'bg-white border border-zinc-200 text-zinc-600'
                        }`}
                      >
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#2D6A4F]">
                        {prof.badge.split('&')[0].trim()}
                      </span>
                    </div>
                    <p className="font-display text-xs font-bold text-zinc-900 leading-snug">
                      {prof.shortLabel}
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-1 line-clamp-2">
                      {prof.subtitle}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-zinc-200/70 flex items-center justify-between text-[10px] font-semibold">
                    <span className={active ? 'text-[#2D6A4F]' : 'text-zinc-500'}>
                      {active ? 'Ficha desplegada' : 'Pinchar para desplegar'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#2D6A4F]">
                      <Printer className="w-3 h-3" aria-hidden="true" />
                      <span>PDF / A4</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Ficha Desplegable e Imprimible en Formato Oficial Amuley */}
          <article
            key={selectedAudience}
            id="amuley-pitch-printable-sheet"
            data-testid="amuley-pitch-printable-sheet"
            className="animate-spring-pop rounded-xl border border-zinc-200 bg-white overflow-hidden shadow-xs"
          >
            {/* Encabezado Institucional Amuley (idéntico al usado en Cotización y Brochure) */}
            <div className="bg-[#2D6A4F] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0">
                  <AmuleyLogo
                    className="w-10 h-10 text-sm"
                    alt={config.brand_name}
                    logoUrl={config.logo_url || config.logo_data_url}
                    logoDataUrl={config.logo_data_url}
                    brandName={config.brand_name}
                    slug={config.slug}
                    brandColor={config.brand_color}
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                    DOSSIER ESTRATÉGICO · {activeProfile.shortLabel.toUpperCase()}
                  </p>
                  <p className="font-display text-sm font-bold text-white truncate">
                    {config.brand_name} · {config.brand_subtitle}
                  </p>
                  <p className="text-[11px] text-emerald-100 font-mono-nums">
                    Emisión: {todayStr} · UF {formatCLP(liveMetrics.ufRate)} · USD{' '}
                    {formatCLP(liveMetrics.dolarRate)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 amuley-print-hide">
                <button
                  type="button"
                  onClick={handlePrintPitchSheet}
                  data-testid="print-pitch-sheet-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-white/15 hover:bg-white/25 border border-white/30 rounded-lg transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>🖨️ Imprimir Ficha</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPitchPdf()}
                  disabled={generatingPitchPdf}
                  data-testid="download-pitch-item-pdf-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#1B4332] bg-white hover:bg-emerald-50 disabled:opacity-60 rounded-lg transition-colors cursor-pointer shadow-xs"
                >
                  <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {generatingPitchPdf ? 'Generando...' : `📄 PDF Formato ${config.brand_name}`}
                  </span>
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5 bg-[#F8F9FA] amuley-print-reset-container">
              {/* Título + Tesis de Valor + KPIs en vivo */}
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 border-b border-zinc-200 pb-4 amuley-print-avoid-break">
                <div className="space-y-1.5 max-w-3xl">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-[#2D6A4F] bg-emerald-100/80 px-2.5 py-0.5 rounded">
                    {activeProfile.badge}
                  </span>
                  <h4 className="font-display text-lg font-bold text-zinc-900">
                    {activeProfile.title}
                  </h4>
                  <p className="text-xs text-zinc-500 font-medium">{activeProfile.subtitle}</p>
                  <p className="text-xs text-zinc-700 leading-relaxed pt-1">
                    {activeProfile.executiveThesis}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 gap-2 shrink-0">
                  <div className="bg-white border border-zinc-200 rounded-lg px-3 py-2">
                    <p className="text-[10px] uppercase font-semibold text-zinc-500">Stock vivo</p>
                    <p className="font-mono-nums text-xs font-bold text-zinc-900">
                      {liveMetrics.availableLots}/{liveMetrics.totalLots} disp.
                    </p>
                  </div>
                  <div className="bg-white border border-zinc-200 rounded-lg px-3 py-2">
                    <p className="text-[10px] uppercase font-semibold text-zinc-500">Desde</p>
                    <p className="font-mono-nums text-xs font-bold text-[#2D6A4F]">
                      {liveMetrics.minUf > 0
                        ? formatUF(liveMetrics.minUf)
                        : formatCLP(liveMetrics.ufRate)}
                    </p>
                    {liveMetrics.minClp > 0 && (
                      <p className="font-mono-nums text-[10px] text-zinc-500">
                        {formatCLP(liveMetrics.minClp)} · {formatUSD(liveMetrics.minUsd)}
                      </p>
                    )}
                  </div>
                  <div className="bg-white border border-zinc-200 rounded-lg px-3 py-2">
                    <p className="text-[10px] uppercase font-semibold text-zinc-500">
                      Sup. promedio
                    </p>
                    <p className="font-mono-nums text-xs font-bold text-zinc-900">
                      {liveMetrics.avgM2 > 0 ? formatSquareMeters(liveMetrics.avgM2) : '5.000 m²'}
                    </p>
                  </div>
                  <div className="bg-white border border-zinc-200 rounded-lg px-3 py-2">
                    <p className="text-[10px] uppercase font-semibold text-zinc-500">
                      Legal y Video
                    </p>
                    <p className="font-mono-nums text-xs font-bold text-zinc-900">
                      {liveMetrics.loadedLegalDocs}/{liveMetrics.totalLegalSlots} ·{' '}
                      {liveMetrics.activeVideosCount} vid.
                    </p>
                  </div>
                </div>
              </div>

              {/* 1. Pilares Estratégicos */}
              <div className="space-y-2.5 amuley-print-avoid-break">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#1B4332]">
                  1. Pilares Estratégicos y Propuesta de Valor
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeProfile.pillars.map((pillar, idx) => (
                    <div
                      key={pillar.title}
                      className="rounded-lg border border-zinc-200 bg-white p-3.5 space-y-1 amuley-print-avoid-break"
                    >
                      <p className="text-xs font-bold text-[#1B4332]">
                        0{idx + 1}. {pillar.title}
                      </p>
                      <p className="text-[11px] text-zinc-600 leading-relaxed">{pillar.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. Diferenciadores Tecnológicos y Ventajas Competitivas */}
              <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-2 amuley-print-avoid-break">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#1B4332]">
                  2. Diferenciadores Tecnológicos y Ventajas Competitivas
                </p>
                <ul className="space-y-1.5">
                  {activeProfile.differentiators.map((diff) => (
                    <li
                      key={diff}
                      className="flex items-start gap-2 text-xs text-zinc-700 leading-relaxed"
                    >
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{diff}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 3. Comparativa Completa: Portales Tradicionales vs Plataforma Amuley */}
              <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-2.5 amuley-print-avoid-break">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#1B4332]">
                  3. Comparativa Completa: Portales Tradicionales vs {config.brand_name}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {PORTAL_COMPARISON_MATRIX.map((row) => (
                    <div
                      key={row.dimension}
                      className="rounded-lg border border-zinc-200/80 bg-zinc-50 p-3 text-[11px] space-y-1 amuley-print-avoid-break"
                    >
                      <p className="font-bold text-zinc-900">{row.dimension}</p>
                      <p className="text-zinc-500 line-through decoration-zinc-400">
                        {row.traditionalPortal}
                      </p>
                      <p className="text-[#1B4332] font-semibold">{row.propTechPlatform}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Próximo paso sugerido */}
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-950 amuley-print-avoid-break">
                <strong className="font-bold text-[#1B4332]">Próximo paso sugerido:</strong>{' '}
                {activeProfile.recommendedNextStep}
              </div>
            </div>

            {/* Pie Institucional Amuley */}
            <div className="bg-white border-t border-zinc-200 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-600">
              <span className="font-semibold text-[#1B4332]">
                {config.brand_name} · {config.brand_subtitle}
              </span>
              <span>
                {contactWa ? `WhatsApp ${contactWa} · ` : ''}
                {contactEmail} · Formato Oficial {config.brand_name}
              </span>
            </div>
          </article>
        </div>
      </section>

      {/* Manual Técnico Confidencial: Exclusivo Rol ADMIN */}
      {isAdminRole && (
        <section
          aria-labelledby="technical-manual-heading"
          data-testid="admin-technical-manual-card"
          className="rounded-xl border border-amber-300 bg-zinc-900 text-zinc-100 p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 shadow-sm amuley-print-hide"
        >
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              <span>Documento Confidencial · Visible Exclusivamente para Rol ADMIN</span>
            </div>
            <h3 id="technical-manual-heading" className="font-display text-lg font-bold text-white">
              Manual Técnico de Infraestructura y Despliegue desde Cero
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Contiene el paso a paso completo para clonar el repositorio en GitHub, crear los bindings
              en Cloudflare Pages (<code className="text-emerald-300">DB</code> D1,{' '}
              <code className="text-emerald-300">MEDIA_BUCKET</code> R2 y{' '}
              <code className="text-emerald-300">AI</code> Workers AI), configurar{' '}
              <code className="text-amber-200">wrangler.toml</code>, definir los secretos obligatorios (
              <code className="text-amber-200">ADMIN_PASSCODE</code> y{' '}
              <code className="text-amber-200">SESSION_SECRET</code>) y el{' '}
              <strong className="text-white">Script SQL Maestro Definitivo</strong> con las 9 tablas
              (incluyendo empresas, multi-parcelación y Postventa/Escrituras), índices únicos compuestos y datos semilla.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleDownloadTechnicalPdf()}
            disabled={generatingTechPdf}
            data-testid="admin-technical-manual-btn"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-zinc-950 bg-amber-300 hover:bg-amber-200 disabled:opacity-60 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Database className="w-4 h-4" aria-hidden="true" />
            <span>
              {generatingTechPdf
                ? 'Generando Manual Técnico...'
                : '🔐 Descargar Manual Técnico: Levantar Plataforma desde 0 (PDF)'}
            </span>
          </button>
        </section>
      )}

      {/* Índice interactivo rápido */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 amuley-print-hide">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-3">
          Índice de Secciones del Manual Operativo ({manualSections.length})
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {manualSections.map((sec) => {
            const Icon = SECTION_ICONS[sec.code] ?? BookOpen;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollToManualSection(sec.id)}
                className="text-left p-3 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-emerald-50 hover:border-emerald-300 transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#2D6A4F] text-white text-xs font-bold">
                    {sec.code.toUpperCase()}
                  </span>
                  <Icon
                    className="w-4 h-4 text-zinc-400 group-hover:text-[#2D6A4F] transition-colors"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-xs font-semibold text-zinc-900 leading-snug line-clamp-2">
                  {sec.title}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Secciones detalladas */}
      <div className="space-y-5 amuley-print-hide">
        {manualSections.map((sec) => {
          const Icon = SECTION_ICONS[sec.code] ?? BookOpen;
          return (
            <section
              key={sec.id}
              id={`manual-sec-${sec.id}`}
              className="rounded-xl border border-zinc-200 bg-white overflow-hidden shadow-xs scroll-mt-20"
            >
              <div className="bg-zinc-50 border-b border-zinc-200 px-6 py-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-lg bg-[#2D6A4F] text-white font-display text-sm font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {sec.code.toUpperCase()}
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-zinc-900">
                      {sec.title}
                    </h3>
                    <p className="text-xs text-zinc-600 mt-0.5">{sec.summary}</p>
                  </div>
                </div>
                <div className="hidden sm:flex w-9 h-9 rounded-lg bg-white border border-zinc-200 text-[#2D6A4F] items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>

              <div className="p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {sec.blocks.map((block) => (
                    <div
                      key={block.subtitle}
                      className="rounded-lg border border-zinc-200/80 bg-[#F8F9FA] p-4 space-y-2.5"
                    >
                      <h4 className="font-display text-xs font-bold uppercase tracking-wide text-[#1B4332]">
                        {block.subtitle}
                      </h4>
                      <ul className="space-y-2">
                        {block.bullets.map((bullet) => (
                          <li
                            key={bullet}
                            className="flex items-start gap-2 text-xs text-zinc-700 leading-relaxed"
                          >
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-950">
                  <Lightbulb
                    className="w-4 h-4 text-[#2D6A4F] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p>
                    <strong className="font-semibold">Tip operativo:</strong> {sec.tip}
                  </p>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
