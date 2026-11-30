'use client';

import { useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { DevicePairingModal } from '@/components/DevicePairingModal';
import { PetFormModal } from '@/components/PetFormModal';
import { useAuth } from '@/context/AuthContext';
import { useCapabilities } from '@/context/CapabilitiesContext';
import { useToast } from '@/context/ToastContext';
import {
  useActiveLostReport,
  useDeclareLostMutation,
  useMarkFoundMutation,
  usePetDetail,
  useResendLostAlertMutation,
  useUnlinkDeviceMutation,
} from '@/hooks/usePetDetail';
import { petsKeys, useUpdatePetMutation } from '@/hooks/usePets';
import { ApiError } from '@/lib/api-client';
import type { CreatePetInput, UpdatePetInput } from '@/types/api';

const OvenbirdPetMap = dynamic(
  () => import('@/components/OvenbirdPetMap').then((mod) => mod.OvenbirdPetMap),
  { ssr: false, loading: () => <p className="text-xs font-medium text-[#76634f]">Cargando mapa...</p> },
);

export default function PetDetailPage() {
  const params = useParams<{ petId: string }>();
  const petId = params?.petId ?? '';
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();
  const { hasVariant } = useCapabilities();
  const { showToast } = useToast();

  const [pairingOpen, setPairingOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [shareContactPhone, setShareContactPhone] = useState(true);

  const {
    data: pet,
    isLoading: loading,
    isError: petLoadFailed,
  } = usePetDetail(petId, !authLoading && Boolean(user));

  const {
    data: activeLost,
    isFetching: refreshingSightings,
    refetch: refetchActiveLost,
  } = useActiveLostReport(pet?.id, Boolean(pet?.isLost));

  const declareLostMutation = useDeclareLostMutation(petId);
  const markFoundMutation = useMarkFoundMutation(petId);
  const resendAlertMutation = useResendLostAlertMutation(petId);
  const unlinkDeviceMutation = useUnlinkDeviceMutation(petId);
  const updatePetMutation = useUpdatePetMutation();

  const togglingLost = declareLostMutation.isPending || markFoundMutation.isPending;
  const resendingAlert = resendAlertMutation.isPending;
  const sightings = activeLost?.sightings ?? [];
  const lostUrl =
    pet?.isLost && activeLost?.publicToken && typeof window !== 'undefined'
      ? `${window.location.origin}/lost/${activeLost.publicToken}`
      : null;

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (petLoadFailed) {
      router.replace('/');
    }
  }, [petLoadFailed, router]);

  const handleDeclareLost = async () => {
    if (!pet) return;
    try {
      const res = await declareLostMutation.mutateAsync({ shareContactPhone });
      if (res.collarCommandSent === false) {
        showToast(
          'Mascota declarada perdida y enlace activo. El collar no confirmó el comando de 5s.',
          'info',
        );
      } else {
        showToast('Mascota declarada como perdida. Collar acelerado a 5s.', 'success');
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 501 || err.status === 404)) {
        showToast('Esta funcionalidad no está implementada en el backend conectado.', 'info');
      } else {
        showToast(err instanceof ApiError ? err.detail : 'No se pudo declarar pérdida', 'error');
      }
    }
  };

  const handleMarkFound = async () => {
    if (!pet) return;
    try {
      await markFoundMutation.mutateAsync();
      showToast('¡Mascota encontrada! Se revocó el enlace público.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.detail : 'No se pudo marcar encontrada', 'error');
    }
  };

  const handleResendAlert = async () => {
    if (!pet) return;
    try {
      const res = await resendAlertMutation.mutateAsync();
      if (res.collarCommandSent) {
        showToast('Comando 5s + sonido reenviado al collar.', 'success');
      } else {
        showToast(
          'El collar no respondió ahora; se reenviará automáticamente al reconectarse.',
          'info',
        );
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.detail : 'No se pudo reenviar la alerta', 'error');
    }
  };

  const handleRefreshSightings = async () => {
    if (!pet) return;
    const result = await refetchActiveLost();
    if (result.isError) {
      showToast('No se pudieron actualizar los avistamientos', 'error');
    }
  };

  const handleUnlink = async () => {
    if (!pet || !window.confirm('¿Desvincular el collar de esta mascota?')) return;
    try {
      await unlinkDeviceMutation.mutateAsync();
      showToast('Collar desvinculado', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.detail : 'No se pudo desvincular', 'error');
    }
  };

  const handleUpdate = async (data: CreatePetInput | UpdatePetInput) => {
    if (!pet) return;
    await updatePetMutation.mutateAsync({ petId: pet.id, input: data as UpdatePetInput });
    showToast('Datos actualizados', 'success');
  };

  const handleCopyUrl = async () => {
    if (!lostUrl) return;
    await navigator.clipboard.writeText(lostUrl);
    showToast('Enlace copiado al portapapeles', 'success');
  };

  if (authLoading || loading || !pet) {
    return (
      <div className="auth-page lost-page mx-auto mt-14 max-w-md">
        <div className="lost-surface p-8 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#b6dff0] bg-[#e3f3fa] text-3xl">
            🐾
          </div>
          <p className="text-sm font-semibold text-[#594331]">Cargando mascota...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page lost-page space-y-6">
      <Link
        href="/"
        className="pet-form-cancel inline-flex items-center gap-2 px-4 py-2 text-xs font-bold shadow-xs"
      >
        ← Volver a Mis Mascotas
      </Link>

      <div className="register-paper lost-pet-paper relative">
        <Image
          className={pet.isLost ? 'lost-puppy lost-puppy-sad' : 'lost-puppy'}
          src={pet.isLost ? '/images/sad-puppy.png' : '/images/login-puppy.png'}
          alt=""
          aria-hidden="true"
          width={832}
          height={725}
        />
        <div className="flex flex-col gap-5 pt-2 sm:flex-row sm:items-center sm:justify-between sm:pr-12">
          <div className="flex items-center gap-4">
            <img
              src={pet.photoUrl || '/images/default-pet.svg'}
              alt={pet.name}
              className="h-24 w-24 shrink-0 rounded-xl border-2 border-[#fffdf4] bg-[#fffdf7] object-cover shadow-sm"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold tracking-tight text-[#3e2b21]">
                  {pet.name}
                </h1>
                {pet.isLost && <span className="lost-badge-alert">PERDIDA</span>}
              </div>
              <p className="text-sm font-semibold text-[#6b4c32]">
                {pet.species}
                {pet.breed ? ` · ${pet.breed}` : ''}
                {pet.birthDate ? ` · Nac: ${pet.birthDate}` : ''}
              </p>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#d6c39b] bg-[#fffdf7] px-2.5 py-1 text-xs font-medium text-[#76634f]">
                <span>Dispositivo:</span>
                {pet.deviceId ? (
                  <span className="font-mono font-semibold text-emerald-700">{pet.deviceId}</span>
                ) : (
                  <span className="font-semibold text-amber-700">Sin collar</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {pet.deviceId ? (
              <button type="button" onClick={handleUnlink} className="pet-unlink-button">
                Desvincular collar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPairingOpen(true)}
                className="lost-call-button"
              >
                Vincular collar
              </button>
            )}
          </div>
        </div>
      </div>

      {hasVariant('lost-pet') && (
        <div className={`lost-surface p-5 ${pet.isLost ? 'pet-lost-active' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-extrabold text-[#3e2b21]">
                Modo Mascota Perdida (Variante G7)
              </h2>
              <p className="mt-1 text-xs font-medium text-[#76634f]">
                {pet.isLost
                  ? 'El enlace público está activo y el collar reporta cada 5 s. Si está fuera de rango, el servidor reenviará la alerta automáticamente al reconectarse.'
                  : 'Genera un enlace público temporal sin login y acelera el reporte del collar.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {pet.isLost && pet.deviceId && (
                <button
                  type="button"
                  onClick={handleResendAlert}
                  disabled={resendingAlert}
                  className="pet-form-cancel pet-form-action-button px-4"
                >
                  {resendingAlert ? 'Reenviando...' : 'Reenviar alerta al collar'}
                </button>
              )}

              {pet.isLost ? (
                <button
                  type="button"
                  onClick={handleMarkFound}
                  disabled={togglingLost}
                  className="lost-call-button"
                >
                  {togglingLost ? 'Procesando...' : '¡La encontré!'}
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#594331]">
                    <input
                      type="checkbox"
                      checked={shareContactPhone}
                      onChange={(e) => setShareContactPhone(e.target.checked)}
                      className="h-4 w-4 rounded border-[#b8a47d] text-[#079bd3] focus:ring-[#079bd3]"
                    />
                    Mostrar mi teléfono en el enlace público
                  </label>
                  <button
                    type="button"
                    onClick={handleDeclareLost}
                    disabled={togglingLost}
                    className="pet-danger-button"
                  >
                    {togglingLost ? 'Activando...' : 'Declarar Mascota Perdida'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {lostUrl && (
            <div className="mt-4 space-y-1.5 rounded-xl border border-[#e9aaa2] bg-[#fffdf7] px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  href={lostUrl}
                  target="_blank"
                  className="truncate text-xs font-mono font-semibold text-rose-700 underline"
                >
                  {lostUrl}
                </Link>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="register-submit dashboard-compact-button px-3.5 text-xs"
                >
                  Copiar enlace
                </button>
              </div>
              {activeLost?.shareContactPhone === false && (
                <p className="text-[11px] font-medium text-[#76634f]">
                  Tu teléfono está oculto en este enlace público (solo podés recibir avistamientos).
                </p>
              )}
            </div>
          )}

          {pet.isLost && (
            <div className="mt-4 rounded-xl border border-[#d6c39b] bg-[#fffdf7] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#3e2b21]">
                  Avistamientos reportados por la comunidad ({sightings.length})
                </h3>
                <button
                  type="button"
                  onClick={handleRefreshSightings}
                  disabled={refreshingSightings}
                  className="text-xs font-bold text-[#087da8] hover:underline disabled:opacity-50"
                >
                  {refreshingSightings ? 'Actualizando...' : 'Actualizar'}
                </button>
              </div>

              {sightings.length === 0 ? (
                <p className="mt-2 text-xs font-medium text-[#76634f]">
                  Todavía no hay avistamientos reportados en el enlace público.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {sightings.map((s) => (
                    <li
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e5d5b3] bg-white px-3 py-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-bold text-[#3e2b21]">
                          {s.reporterName ? s.reporterName : 'Avistamiento anónimo'} ·{' '}
                          <span className="font-normal text-[#76634f]">
                            {new Date(s.createdAt).toLocaleString()}
                          </span>
                        </p>
                        {s.note && <p className="text-[#594331]">{s.note}</p>}
                        <p className="font-mono text-[11px] text-[#8a653d]">
                          {s.lat.toFixed(6)}, {s.lon.toFixed(6)}
                        </p>
                        {s.reporterContact && (
                          <p className="text-[11px] font-semibold text-[#087da8]">
                            Contacto:{' '}
                            <a href={`tel:${s.reporterContact}`} className="underline">
                              {s.reporterContact}
                            </a>
                          </p>
                        )}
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
          )}
        </div>
      )}

      {pet.deviceId ? (
        <div className="lost-surface p-5">
          <h2 className="mb-3 text-base font-extrabold text-[#3e2b21]">
            Ubicación y telemetría en vivo
          </h2>
          <OvenbirdPetMap petId={pet.id} deviceId={pet.deviceId} />
        </div>
      ) : (
        <div className="lost-surface border-dashed p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#b6dff0] bg-[#e3f3fa] text-2xl">
            🐾
          </div>
          <p className="text-sm font-medium text-[#76634f]">
            Vinculá un dispositivo Ovenbird para ver la ubicación y telemetría en vivo.
          </p>
        </div>
      )}

      <PetFormModal
        open={editOpen}
        initialPet={pet}
        onClose={() => setEditOpen(false)}
        onSubmit={handleUpdate}
      />

      <DevicePairingModal
        open={pairingOpen}
        pet={pet}
        onClose={() => setPairingOpen(false)}
        onLinked={(updated) => {
          queryClient.setQueryData(petsKeys.detail(pet.id), updated);
          void queryClient.invalidateQueries({ queryKey: petsKeys.all });
        }}
      />
    </div>
  );
}
