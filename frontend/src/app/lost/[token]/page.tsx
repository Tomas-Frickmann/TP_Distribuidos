'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useParams } from 'next/navigation';
import React, { useState } from 'react';
import { usePublicLostPet, useReportSightingMutation } from '@/hooks/usePublicLostPet';
import { ApiError } from '@/lib/api-client';

const OvenbirdPublicPetMap = dynamic(
  () => import('@/components/OvenbirdPetMap').then((mod) => mod.OvenbirdPublicPetMap),
  { ssr: false, loading: () => <p className="text-xs font-medium text-[#76634f]">Cargando mapa...</p> },
);

interface LocationValue {
  lat?: number;
  lon?: number;
  fix?: string;
}

function extractLocation(dps?: Record<string, { value: unknown; ts: string }>): LocationValue | null {
  const raw = dps?.location?.value;
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  if (typeof candidate.lat === 'number' && typeof candidate.lon === 'number') {
    return {
      lat: candidate.lat,
      lon: candidate.lon,
      fix: typeof candidate.fix === 'string' ? candidate.fix : undefined,
    };
  }
  return null;
}

export default function PublicLostPetPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? '';

  const { data, isLoading: loading, error: queryError } = usePublicLostPet(token);
  const reportSightingMutation = useReportSightingMutation(token);

  const [revokedOnSubmit, setRevokedOnSubmit] = useState(false);
  const [latInput, setLatInput] = useState('');
  const [lonInput, setLonInput] = useState('');
  const [note, setNote] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [locating, setLocating] = useState(false);
  const [sightingError, setSightingError] = useState<string | null>(null);
  const [sightingSuccess, setSightingSuccess] = useState<string | null>(null);

  const notFound =
    revokedOnSubmit || (queryError instanceof ApiError && queryError.status === 404);
  const submittingSighting = reportSightingMutation.isPending;

  const handleUseCurrentLocation = () => {
    setSightingError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setSightingError('Tu navegador no soporta geolocalización. Podés ingresar latitud y longitud manualmente.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatInput(pos.coords.latitude.toFixed(6));
        setLonInput(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setSightingError('No se pudo obtener tu ubicación GPS. Verificá los permisos o cargala manualmente.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSubmitSighting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSightingError(null);
    setSightingSuccess(null);

    const lat = Number(latInput);
    const lon = Number(lonInput);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      setSightingError('Ingresá una latitud (-90 a 90) y longitud (-180 a 180) válidas, o usá tu GPS.');
      return;
    }

    try {
      await reportSightingMutation.mutateAsync({
        lat,
        lon,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(reporterName.trim() ? { reporterName: reporterName.trim() } : {}),
        ...(reporterContact.trim() ? { reporterContact: reporterContact.trim() } : {}),
      });
      setNote('');
      setSightingSuccess('¡Gracias! Tu avistamiento quedó registrado para el dueño.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setRevokedOnSubmit(true);
      } else {
        setSightingError(err instanceof ApiError ? err.detail : 'No se pudo enviar el avistamiento');
      }
    }
  };

  if (loading) {
    return (
      <div className="auth-page lost-page mx-auto mt-14 max-w-md">
        <div className="lost-surface p-8 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#b6dff0] bg-[#e3f3fa] text-3xl">
            🐾
          </div>
          <p className="text-sm font-semibold text-[#594331]">Buscando reporte...</p>
        </div>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="auth-page lost-page mx-auto mt-14 max-w-md">
        <div className="register-paper lost-pet-paper text-center">
          <Image
            className="lost-puppy"
            src="/images/login-puppy.png"
            alt=""
            aria-hidden="true"
            width={832}
            height={725}
          />
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#d6c39b] bg-[#fffdf7] text-3xl">
            🐾
          </div>
          <h1 className="text-xl font-extrabold text-[#3e2b21]">Enlace no disponible</h1>
          <p className="mt-2 text-sm text-[#76634f]">
            Esta mascota ya fue encontrada o el enlace fue revocado. Ya podés cerrar esta ventana.
          </p>
        </div>
      </div>
    );
  }

  const location = extractLocation(data.status?.dps);
  const batteryRaw = data.status?.dps?.battery_pct?.value;
  const battery = typeof batteryRaw === 'number' ? batteryRaw : null;

  return (
    <div className="auth-page lost-page mx-auto mt-3 max-w-2xl space-y-5">
      <div className="lost-surface lost-header-card px-6 py-4 pt-5">
        <Image
          className="lost-puppy lost-puppy-sad"
          src="/images/sad-puppy.png"
          alt=""
          aria-hidden="true"
          width={832}
          height={725}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 pr-14 sm:pr-16">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#b6dff0] bg-[#e3f3fa] text-xl shadow-xs">
              🐾
            </span>
            <div>
              <p className="text-xs font-semibold text-[#8a653d]">
                ¿Han visto a Blue? · Alerta de mascota perdida
              </p>
              <p className="text-base font-extrabold tracking-tight text-[#3e2b21]">
                ¿Viste a {data.pet.name}? Ayudanos a encontrarla
              </p>
            </div>
          </div>
          <span className="lost-badge-alert">PERDIDA</span>
        </div>
      </div>

      <div className="register-paper lost-pet-paper">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <img
            src={data.pet.photoUrl || '/images/default-pet.svg'}
            alt={data.pet.name}
            className="h-56 w-full shrink-0 rounded-xl border-2 border-[#fffdf4] bg-[#fffdf7] object-cover shadow-sm sm:h-48 sm:w-48"
          />
          <div className="flex-1">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#3e2b21]">
              {data.pet.name}
            </h1>
            <p className="text-sm font-semibold text-[#6b4c32]">
              {data.pet.species}
              {data.pet.breed ? ` · ${data.pet.breed}` : ''}
            </p>
            <p className="mt-2 text-xs font-medium text-[#76634f]">
              Perdida desde: {new Date(data.startedAt).toLocaleString()}
            </p>

            {data.contactPhone && (
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={`tel:${data.contactPhone}`} className="lost-call-button">
                  Llamar a {data.ownerName ?? 'dueño'}: {data.contactPhone}
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="lost-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#3e2b21]">Última telemetría del collar</h2>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              data.status?.online
                ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                : 'border-[#d6c39b] bg-[#f3e7cb] text-[#6b4c32]'
            }`}
          >
            {data.status?.online ? 'Collar Online' : 'Sin señal reciente'}
          </span>
        </div>

        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div className="lost-metric-box">
            <p className="text-xs font-semibold text-[#8a653d]">Coordenadas GPS</p>
            {location?.lat !== undefined && location?.lon !== undefined ? (
              <p className="mt-1 font-mono text-sm font-semibold text-[#3e2b21]">
                {location.lat.toFixed(6)}, {location.lon.toFixed(6)}
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#76634f]">Sin coordenadas GPS disponibles</p>
            )}
          </div>

          <div className="lost-metric-box">
            <p className="text-xs font-semibold text-[#8a653d]">Batería y último reporte</p>
            <p className="mt-1 text-sm font-semibold text-[#3e2b21]">
              {battery !== null ? `${battery}%` : 'N/D'} ·{' '}
              {data.status?.lastSeenAt
                ? new Date(data.status.lastSeenAt).toLocaleTimeString()
                : 'Sin fecha'}
            </p>
          </div>
        </div>

        {data.embedToken && data.deviceId ? (
          <div className="mt-4">
            <OvenbirdPublicPetMap deviceId={data.deviceId} embedToken={data.embedToken} />
          </div>
        ) : (
          location?.lat !== undefined &&
          location?.lon !== undefined && (
            <div className="mt-4">
              <a
                href={`https://www.google.com/maps?q=${location.lat},${location.lon}`}
                target="_blank"
                rel="noreferrer"
                className="register-submit dashboard-compact-button px-4"
              >
                Abrir ubicación en Google Maps ↗
              </a>
            </div>
          )
        )}
      </div>

      <div className="lost-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#3e2b21]">
              ¿La viste? Reportar avistamiento
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#76634f]">
              Si el collar está fuera de rango o sin señal, podés compartir dónde la viste para avisar al dueño.
            </p>
          </div>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="lost-call-button dashboard-compact-pill"
          >
            {locating ? 'Obteniendo GPS...' : 'Usar mi ubicación GPS actual'}
          </button>
        </div>

        <form onSubmit={handleSubmitSighting} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#594331]">Latitud</label>
              <input
                type="number"
                step="any"
                required
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                placeholder="-38.0055"
                className="mt-1 w-full rounded-lg border border-[#d6c39b] bg-[#fffdf7] px-3 py-2 text-xs text-[#3e2b21]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#594331]">Longitud</label>
              <input
                type="number"
                step="any"
                required
                value={lonInput}
                onChange={(e) => setLonInput(e.target.value)}
                placeholder="-57.5426"
                className="mt-1 w-full rounded-lg border border-[#d6c39b] bg-[#fffdf7] px-3 py-2 text-xs text-[#3e2b21]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#594331]">
              Referencia o nota (opcional)
            </label>
            <input
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Estaba en la esquina de la plaza, yendo hacia el norte"
              className="mt-1 w-full rounded-lg border border-[#d6c39b] bg-[#fffdf7] px-3 py-2 text-xs text-[#3e2b21]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#594331]">
                Tu nombre (opcional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="Ej: Ana"
                className="mt-1 w-full rounded-lg border border-[#d6c39b] bg-[#fffdf7] px-3 py-2 text-xs text-[#3e2b21]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#594331]">
                Tu teléfono (opcional, solo lo ve el dueño)
              </label>
              <input
                type="text"
                maxLength={80}
                value={reporterContact}
                onChange={(e) => setReporterContact(e.target.value)}
                placeholder="Ej: +54 9 223..."
                className="mt-1 w-full rounded-lg border border-[#d6c39b] bg-[#fffdf7] px-3 py-2 text-xs text-[#3e2b21]"
              />
            </div>
          </div>

          {sightingError && (
            <p className="register-error rounded-xl border px-3 py-2 text-xs font-semibold text-rose-800">
              {sightingError}
            </p>
          )}
          {sightingSuccess && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              {sightingSuccess}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSighting}
            className="register-submit dashboard-compact-button px-4 text-xs"
          >
            {submittingSighting ? 'Enviando...' : 'Enviar avistamiento'}
          </button>
        </form>
      </div>

      <div className="lost-surface p-5">
        <h2 className="text-base font-extrabold text-[#3e2b21]">
          Avistamientos de la comunidad ({data.sightings?.length ?? 0})
        </h2>
        {!data.sightings || data.sightings.length === 0 ? (
          <p className="mt-2 text-xs font-medium text-[#76634f]">
            Todavía no hay avistamientos reportados por terceros.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {data.sightings.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6c39b] bg-[#fffdf7] px-3.5 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-[#3e2b21]">
                    {s.reporterName ? `Reportado por ${s.reporterName}` : 'Avistamiento anónimo'} ·{' '}
                    <span className="font-normal text-[#76634f]">
                      {new Date(s.createdAt).toLocaleString()}
                    </span>
                  </p>
                  {s.note && <p className="text-[#594331]">{s.note}</p>}
                  <p className="font-mono text-[11px] text-[#8a653d]">
                    {s.lat.toFixed(6)}, {s.lon.toFixed(6)}
                  </p>
                </div>
                <a
                  href={`https://www.google.com/maps?q=${s.lat},${s.lon}`}
                  target="_blank"
                  rel="noreferrer"
                  className="lost-call-button dashboard-compact-pill"
                >
                  Ver en mapa ↗
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
