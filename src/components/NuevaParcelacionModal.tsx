import { useEffect, useState } from 'react';
import { AlertCircle, Building2, Globe, MapPin, Palette, Plus, X } from 'lucide-react';
import type { ProjectConfig, ProjectSummary } from '../types/parcela';
import { slugifyProjectName, validateProjectSlug } from '../utils/multiProyecto';

interface NuevaParcelacionModalProps {
  open: boolean;
  authToken: string | null;
  onClose: () => void;
  onCreated: (payload: {
    proyecto: ProjectConfig;
    proyectos: ProjectSummary[];
  }) => void;
}

const COLOR_PRESETS = ['#2D6A4F', '#1B4332', '#0F766E', '#1D4ED8', '#7C2D12'];

export function NuevaParcelacionModal({
  open,
  authToken,
  onClose,
  onCreated,
}: NuevaParcelacionModalProps) {
  const [brandName, setBrandName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [dominio, setDominio] = useState('');
  const [comuna, setComuna] = useState('');
  const [region, setRegion] = useState('');
  const [sector, setSector] = useState('');
  const [brandColor, setBrandColor] = useState('#2D6A4F');
  const [whatsapp, setWhatsapp] = useState('56987654321');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setBrandName('');
    setSlug('');
    setSlugEditedManually(false);
    setDominio('');
    setComuna('');
    setRegion('');
    setSector('');
    setBrandColor('#2D6A4F');
    setWhatsapp('56987654321');
    setErrorMsg(null);
    setSubmitting(false);
  }, [open]);

  if (!open) return null;

  const handleNameChange = (val: string) => {
    setBrandName(val);
    if (!slugEditedManually) {
      setSlug(slugifyProjectName(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanName = brandName.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Ingresa un nombre válido para el loteo (mínimo 2 caracteres).');
      return;
    }

    const cleanSlug = slugifyProjectName(slug || cleanName);
    if (!validateProjectSlug(cleanSlug)) {
      setErrorMsg(
        'El identificador URL (slug) debe contener al menos 2 caracteres con minúsculas, números y guiones (ej. amuley-2).'
      );
      return;
    }

    if (!comuna.trim() || !region.trim() || !sector.trim()) {
      setErrorMsg('Completa Comuna, Región y Sector del proyecto.');
      return;
    }

    if (!authToken) {
      setErrorMsg('Sesión administrativa expirada. Vuelve a iniciar sesión.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/proyectos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          brand_name: cleanName,
          slug: cleanSlug,
          dominio_personalizado: dominio.trim(),
          comuna: comuna.trim(),
          region: region.trim(),
          sector: sector.trim(),
          brand_color: brandColor,
          whatsapp_number: whatsapp.trim(),
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        proyecto?: ProjectConfig;
        config?: ProjectConfig;
        proyectos?: ProjectSummary[];
        error?: string;
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'No se pudo crear la nueva parcelación.');
      }

      const createdConfig = data.proyecto || data.config;
      if (!createdConfig) {
        throw new Error('Respuesta incompleta del servidor al crear parcelación.');
      }

      onCreated({
        proyecto: createdConfig,
        proyectos: Array.isArray(data.proyectos) ? data.proyectos : [],
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al crear la parcelación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nueva-parcelacion-title"
      data-testid="nueva-parcelacion-modal"
      className="fixed inset-0 z-[2600] bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="animate-spring-pop w-full max-w-xl bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#2D6A4F] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-emerald-200 shrink-0" aria-hidden="true" />
            <div>
              <h3 id="nueva-parcelacion-title" className="font-display font-bold text-base">
                Nueva Parcelación (Loteo Aislado)
              </h3>
              <p className="text-[11px] text-emerald-100">
                Crea un proyecto independiente con mapa, lotes, R2 y leads 100% separados.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="np-brand-name"
                className="block font-semibold text-zinc-700 mb-1"
              >
                Nombre del Loteo *
              </label>
              <input
                id="np-brand-name"
                type="text"
                required
                value={brandName}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ej. Parcelas Amuley II"
                className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-[#2D6A4F]"
              />
            </div>

            <div>
              <label htmlFor="np-slug" className="block font-semibold text-zinc-700 mb-1">
                Identificador URL / Slug *
              </label>
              <input
                id="np-slug"
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugEditedManually(true);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                }}
                placeholder="amuley-2"
                className="w-full px-3.5 py-2 font-mono-nums text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-[#2D6A4F]"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                URL pública:{' '}
                <code className="font-mono-nums text-emerald-800">
                  ?proyecto={slug || 'amuley-2'}
                </code>
              </p>
            </div>

            <div>
              <label htmlFor="np-dominio" className="block font-semibold text-zinc-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                  <span>Dominio Personalizado (opcional)</span>
                </span>
              </label>
              <input
                id="np-dominio"
                type="text"
                value={dominio}
                onChange={(e) => setDominio(e.target.value)}
                placeholder="etapa2.parcelasamuley.cl"
                className="w-full px-3.5 py-2 font-mono-nums text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-[#2D6A4F]"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Si apuntas un CNAME en Cloudflare, abrirá directo este proyecto.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
              <span>Ubicación Geográfica del Proyecto</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="np-comuna" className="block font-medium text-zinc-700 mb-1">
                  Comuna *
                </label>
                <input
                  id="np-comuna"
                  type="text"
                  required
                  value={comuna}
                  onChange={(e) => setComuna(e.target.value)}
                  placeholder="Ej. Pichilemu"
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label htmlFor="np-region" className="block font-medium text-zinc-700 mb-1">
                  Región *
                </label>
                <input
                  id="np-region"
                  type="text"
                  required
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="Ej. O'Higgins"
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label htmlFor="np-sector" className="block font-medium text-zinc-700 mb-1">
                  Sector *
                </label>
                <input
                  id="np-sector"
                  type="text"
                  required
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  placeholder="Ej. Cáhuil"
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div>
              <label className="block font-semibold text-zinc-700 mb-1.5">
                <span className="inline-flex items-center gap-1">
                  <Palette className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                  <span>Color Principal</span>
                </span>
              </label>
              <div className="flex items-center gap-2">
                {COLOR_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setBrandColor(hex)}
                    aria-label={`Seleccionar color ${hex}`}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                      brandColor.toLowerCase() === hex.toLowerCase()
                        ? 'border-zinc-900 scale-110'
                        : 'border-white shadow-xs'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Selector de color personalizado"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="w-8 h-8 rounded cursor-pointer border border-zinc-300 bg-white p-0.5"
                />
                <span className="font-mono-nums text-[11px] text-zinc-600">{brandColor}</span>
              </div>
            </div>

            <div>
              <label htmlFor="np-whatsapp" className="block font-semibold text-zinc-700 mb-1">
                WhatsApp Comercial (opcional)
              </label>
              <input
                id="np-whatsapp"
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="56987654321"
                className="w-full px-3.5 py-2 font-mono-nums text-xs border border-zinc-300 rounded-lg"
              />
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="pt-2 border-t border-zinc-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="submit-nueva-parcelacion-btn"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-55 rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Creando parcelación...' : 'Crear Parcelación'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
