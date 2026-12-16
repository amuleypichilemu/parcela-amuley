interface ConfianzaPagoSectionProps {
  onScheduleVisit: () => void;
}

const PILARES = [
  {
    numero: '01.',
    titulo: 'Rol propio individual SII',
    detalle:
      'Cada parcela cuenta con su propio rol de avalúo asignado e inscripción independiente en el Conservador de Bienes Raíces de Pichilemu.',
  },
  {
    numero: '02.',
    titulo: 'Estacado topográfico en terreno',
    detalle:
      'Deslindes marcados físicamente con estacas visibles para verificar vértices exactos y polígono real durante tu recorrido.',
  },
  {
    numero: '03.',
    titulo: 'Documentación SAG al día',
    detalle:
      'Subdivisión predial aprobada, plano archivado y carpeta legal disponible para revisión previa de tu abogado o notaría.',
  },
  {
    numero: '04.',
    titulo: 'Atención directa sin comisiones',
    detalle:
      'Trato directo con el equipo del proyecto en Pichilemu, sin recargos de corretaje ni intermediarios.',
  },
];

export function ConfianzaPagoSection({ onScheduleVisit }: ConfianzaPagoSectionProps) {
  return (
    <section id="confianza" className="py-14 lg:py-20 bg-[#F8F9FA] border-b border-zinc-200">
      <div className="max-w-7xl mx-auto px-6 space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-zinc-500">
              Respaldo legal y modalidades comerciales
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-zinc-900">
              Compra con tranquilidad
            </h2>
          </div>
          <button
            type="button"
            onClick={onScheduleVisit}
            className="text-sm font-semibold text-[#2D6A4F] hover:underline underline-offset-4 whitespace-nowrap self-start md:self-auto cursor-pointer"
          >
            Solicitar carpeta legal completa
          </button>
        </div>

        {/* 4 Pilares de Confianza */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {PILARES.map((pilar) => (
            <div
              key={pilar.numero}
              className="rounded-xl border border-zinc-200 bg-white p-6 space-y-2.5"
            >
              <span className="font-mono-nums text-xs font-semibold text-[#2D6A4F]">
                {pilar.numero}
              </span>
              <h3 className="font-display text-base font-semibold text-zinc-900">
                {pilar.titulo}
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">{pilar.detalle}</p>
            </div>
          ))}
        </div>

        {/* Modalidades de Pago */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl border border-zinc-200 bg-white p-6 lg:p-7 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#2D6A4F]">Modalidad 01 · Escritura rápida</p>
              <h3 className="font-display text-xl font-bold text-zinc-900">
                Pago al Contado con descuento
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Accede a un descuento preferencial sobre el valor lista cerrando compra directa.
                Reserva tu parcela con $500.000 (descontables del precio total) y firma escritura en
                notaría de Pichilemu o Santiago.
              </p>
            </div>
            <div className="pt-4 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-600">
              <span>Reserva: $500.000</span>
              <span>Plazo escritura: 15 a 30 días</span>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-6 lg:p-7 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#2D6A4F]">Modalidad 02 · Financiamiento</p>
              <h3 className="font-display text-xl font-bold text-zinc-900">
                Crédito Directo · Pie + Cuotas
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Financiamiento directo con el proyecto sin evaluación bancaria. Pie desde el 40%
                al firmar promesa y saldo pactado en cuotas fijas en UF de hasta 36 meses.
              </p>
            </div>
            <div className="pt-4 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-600">
              <span>Pie mínimo: 40%</span>
              <span>Cuotas directas: hasta 36 meses</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
