import { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { AmuleyLogo } from './AmuleyLogo';

export interface AdminUser {
  email: string;
  nombre: string;
  rol: string;
}

interface AdminAuthModalProps {
  open: boolean;
  brandName: string;
  logoUrl?: string | null;
  slug?: string;
  brandColor?: string;
  onClose: () => void;
  onAuthSuccess: (token: string, user: AdminUser) => void;
}

export function AdminAuthModal({
  open,
  brandName,
  logoUrl,
  slug,
  brandColor,
  onClose,
  onAuthSuccess,
}: AdminAuthModalProps) {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authNombre, setAuthNombre] = useState('Equipo Amuley');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCheckingAuth(true);
    setAuthError(null);

    fetch('/api/admin/me', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: { needsSetup?: boolean }) => {
        if (!cancelled) {
          setNeedsSetup(Boolean(data.needsSetup));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthError('No se pudo conectar con /api/admin/me.');
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingAuth(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/me', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: needsSetup ? 'setup' : 'login',
          nombre: authNombre,
          email: authEmail,
          password: authPassword,
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        token?: string;
        user?: AdminUser;
        error?: string;
      };
      if (!res.ok || !data.authenticated || !data.token || !data.user) {
        throw new Error(data.error || 'No se pudo iniciar sesión.');
      }
      setAuthPassword('');
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error de autenticación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[2000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-auth-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full p-7 space-y-5 shadow-xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex justify-center">
          <AmuleyLogo
            className="w-16 h-16 text-xl"
            alt={brandName}
            logoUrl={logoUrl}
            brandName={brandName}
            slug={slug}
            brandColor={brandColor}
          />
        </div>

        <div className="space-y-1.5 text-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2D6A4F]">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Acceso Administración · {brandName}</span>
          </div>
          <h2 id="admin-auth-modal-title" className="font-display text-xl font-bold text-zinc-900">
            {checkingAuth
              ? 'Verificando sesión...'
              : needsSetup
              ? 'Configurar Primer Administrador'
              : 'Iniciar sesión de Equipo'}
          </h2>
          <p className="text-xs text-zinc-600 leading-relaxed">
            {needsSetup
              ? 'Crea la primera cuenta administrativa en la base de datos para habilitar la gestión.'
              : 'Ingresa tus credenciales para importar planos CAD (.DXF), editar precios y gestionar avances.'}
          </p>
        </div>

        {!checkingAuth && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {needsSetup && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  value={authNombre}
                  onChange={(e) => setAuthNombre(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Correo electrónico
              </label>
              <input
                type="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="equipo@amuley.cl"
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Contraseña</label>
              <input
                type="password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="••••••••"
                minLength={6}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                required
              />
            </div>

            {authError && (
              <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting
                ? 'Validando...'
                : needsSetup
                ? 'Crear Administrador y Entrar'
                : 'Ingresar al Panel'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
