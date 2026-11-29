'use client';

import { useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DevicePairingModal } from '@/components/DevicePairingModal';
import { PetFormModal } from '@/components/PetFormModal';
import { useAuth } from '@/context/AuthContext';
import { useCapabilities } from '@/context/CapabilitiesContext';
import { useToast } from '@/context/ToastContext';
import {
  petsKeys,
  useCreatePetMutation,
  useDeletePetMutation,
  usePetsList,
  useUpdatePetMutation,
} from '@/hooks/usePets';
import { ApiError } from '@/lib/api-client';
import type { CreatePetInput, Pet, UpdatePetInput } from '@/types/api';
import dynamic from 'next/dynamic';

const OvenbirdPetsOverviewMap = dynamic(
  () =>
    import('@/components/OvenbirdPetsOverviewMap').then((mod) => mod.OvenbirdPetsOverviewMap),
  {
    ssr: false,
    loading: () => <p className="text-xs font-medium text-[#76634f]">Cargando mapa...</p>,
  },
);
export default function DashboardPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading, logout } = useAuth();
  const { variants } = useCapabilities();
  const { showToast } = useToast();

  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<Pet | null>(null);
  const [pairingPet, setPairingPet] = useState<Pet | null>(null);

  const {
    data: petsResponse,
    isLoading: loadingPets,
    error: petsQueryError,
  } = usePetsList(page, 20, !authLoading && Boolean(user));

  const createPetMutation = useCreatePetMutation();
  const updatePetMutation = useUpdatePetMutation();
  const deletePetMutation = useDeletePetMutation();

  const pets = useMemo(() => petsResponse?.data ?? [], [petsResponse]);
  const total = petsResponse?.meta.total ?? 0;
  const loadError = petsQueryError
    ? petsQueryError instanceof ApiError
      ? petsQueryError.detail
      : 'Error cargando mascotas'
    : null;

  const petsWithDevice = useMemo(() => pets.filter((p) => Boolean(p.deviceId)), [pets]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const mapSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (petsWithDevice.length === 0) {
      setSelectedDeviceId(null);
      return;
    }
    const stillExists = petsWithDevice.some((p) => p.deviceId === selectedDeviceId);
    if (!stillExists) {
      setSelectedDeviceId(petsWithDevice[0].deviceId);
    }
  }, [petsWithDevice, selectedDeviceId]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const handleSavePet = async (data: CreatePetInput | UpdatePetInput) => {
    if (editingPet) {
      await updatePetMutation.mutateAsync({ petId: editingPet.id, input: data as UpdatePetInput });
      showToast('Mascota actualizada', 'success');
    } else {
      await createPetMutation.mutateAsync(data as CreatePetInput);
      showToast('Mascota creada', 'success');
    }
  };

  const handleDeletePet = async (pet: Pet) => {
    if (!window.confirm(`¿Eliminar a ${pet.name}?`)) return;
    try {
      await deletePetMutation.mutateAsync(pet.id);
      showToast('Mascota eliminada', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.detail : 'No se pudo eliminar', 'error');
    }
  };

  const handleFocusPetOnMap = (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (authLoading || !user) {
    return (
      <div className="auth-page lost-page mx-auto mt-14 max-w-md">
        <div className="lost-surface p-8 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#b6dff0] bg-[#e3f3fa] text-3xl">
            🐾
          </div>
          <p className="text-sm font-semibold text-[#594331]">Cargando sesión...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page lost-page space-y-7">
      <header className="lost-surface lost-header-card px-6 py-5">
        <Image
          className="lost-puppy dashboard-puppy"
          src="/images/login-puppy.png"
          alt=""
          aria-hidden="true"
          width={832}
          height={725}
        />
        <div className="flex flex-wrap items-center justify-between gap-4 pr-14 sm:pr-16">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#b6dff0] bg-[#e3f3fa] text-2xl shadow-xs">
              🐾
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#b6dff0] bg-[#e3f3fa] px-2.5 py-0.5 text-[11px] font-bold text-[#087da8]">
                  Las Pistas de Blue
                </span>
                {variants.length > 0 && (
                  <span className="rounded-full border border-[#e3c085] bg-[#fff5db] px-2.5 py-0.5 text-[11px] font-bold text-[#8a5512]">
                    {variants.join(', ')}
                  </span>
                )}
              </div>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#3e2b21]">
                ¿Han visto a Blue?
              </h1>
              <p className="text-xs font-medium text-[#76634f]">
                {total} {total === 1 ? 'mascota registrada' : 'mascotas registradas'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full border border-[#d6c39b] bg-[#fffdf7] px-3 py-1.5 text-xs font-bold text-[#594331]">
              {user.name}
            </span>
            <button
              type="button"
              onClick={() => {
                void logout().then(() => router.push('/login'));
              }}
              className="pet-form-cancel pet-form-action-button px-4"
            >
              Salir
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingPet(null);
                setFormOpen(true);
              }}
              className="register-submit dashboard-compact-button px-4"
            >
              + Agregar mascota
            </button>
          </div>
        </div>
      </header>

      {loadError && (
        <p className="register-error rounded-xl border px-4 py-2.5 text-xs font-semibold text-rose-800 shadow-xs">
          {loadError}
        </p>
      )}

      {loadingPets ? (
        <div className="lost-surface mx-auto max-w-md p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#b6dff0] bg-[#e3f3fa] text-2xl">
            🐾
          </div>
          <p className="text-sm font-semibold text-[#594331]">Cargando mascotas...</p>
        </div>
      ) : pets.length === 0 ? (
        <div className="register-paper lost-pet-paper mx-auto max-w-lg py-10 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#d6c39b] bg-[#fffdf7] text-2xl">
            🐾
          </div>
          <p className="text-base font-extrabold text-[#3e2b21]">Todavía no cargaste mascotas</p>
          <p className="mt-1 text-xs font-medium text-[#76634f]">
            Agregá tu primera mascota para vincular su collar IoT y seguir su ubicación.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingPet(null);
              setFormOpen(true);
            }}
            className="register-submit mt-5 inline-flex items-center justify-center px-5 py-2.5 text-xs"
          >
            + Agregar mi primera mascota
          </button>
        </div>
      ) : (
        <div
          className={
            petsWithDevice.length > 0
              ? 'grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]'
              : ''
          }
        >
          <div
            className={
              petsWithDevice.length > 0
                ? 'grid grid-cols-1 gap-5'
                : 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3'
            }
          >
            {pets.map((pet) => {
              const isSelectedOnMap = Boolean(pet.deviceId && pet.deviceId === selectedDeviceId);
              return (
                <div
                  key={pet.id}
                  className={`dashboard-pet-card group flex flex-col overflow-hidden ${
                    isSelectedOnMap ? 'ring-2 ring-[#079bd3]' : ''
                  }`}
                >
                  <div className="p-3 pb-0">
                    <div className="relative h-44 w-full overflow-hidden rounded-xl border-2 border-[#fffdf4] bg-[#fffdf7] shadow-xs">
                      <img
                        src={pet.photoUrl || '/images/default-pet.svg'}
                        alt={pet.name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                      />
                      {pet.isLost && (
                        <span className="lost-badge-alert absolute right-2.5 top-2.5">PERDIDA</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5 pt-4">
                    <div>
                      <h2 className="text-lg font-extrabold tracking-tight text-[#3e2b21]">
                        {pet.name}
                      </h2>
                      <p className="text-xs font-semibold text-[#6b4c32]">
                        {pet.species}
                        {pet.breed ? ` · ${pet.breed}` : ''}
                      </p>
                      <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#d6c39b] bg-[#fffdf7] px-2.5 py-1 text-xs font-medium text-[#76634f]">
                        <span>Collar:</span>
                        {pet.deviceId ? (
                          <span className="font-mono font-semibold text-emerald-700">
                            {pet.deviceId}
                          </span>
                        ) : (
                          <span className="font-semibold text-amber-700">Sin vincular</span>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href={`/pets/${pet.id}`}
                          className="register-submit dashboard-compact-button flex-1 whitespace-nowrap px-3.5"
                        >
                          Ver detalle y mapa
                        </Link>
                        {pet.deviceId ? (
                          <button
                            type="button"
                            onClick={() => handleFocusPetOnMap(pet.deviceId!)}
                            className="lost-call-button dashboard-compact-pill"
                          >
                            Centrar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPairingPet(pet)}
                            className="lost-call-button dashboard-compact-pill"
                          >
                            Vincular
                          </button>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPet(pet);
                            setFormOpen(true);
                          }}
                          className="pet-form-cancel pet-form-action-button flex-1"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePet(pet)}
                          className="dashboard-delete-button flex-1"
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {petsWithDevice.length > 0 && (
            <aside ref={mapSectionRef} className="lost-surface space-y-4 p-5 lg:sticky lg:top-6">
              <div className="space-y-3">
                <div>
                  <h2 className="text-base font-extrabold text-[#3e2b21]">
                    Mapa en vivo de tus mascotas
                  </h2>
                  <p className="text-xs font-medium text-[#76634f]">
                    Seleccioná una mascota para centrar el mapa y ver su estado en vivo.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {petsWithDevice.map((pet) => {
                    const isSelected = pet.deviceId === selectedDeviceId;
                    return (
                      <button
                        key={pet.id}
                        type="button"
                        onClick={() => {
                          if (pet.deviceId) setSelectedDeviceId(pet.deviceId);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                          isSelected
                            ? 'border-[#079bd3] bg-[#079bd3] text-white shadow-xs'
                            : 'border-[#d6c39b] bg-[#fffdf7] text-[#594331] hover:border-[#079bd3]'
                        }`}
                      >
                        <span>{pet.name}</span>
                        {pet.isLost && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                              isSelected
                                ? 'bg-white/20 text-white'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            PERDIDA
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <OvenbirdPetsOverviewMap
                pets={petsWithDevice}
                selectedDeviceId={selectedDeviceId}
                onSelectDevice={setSelectedDeviceId}
              />
            </aside>
          )}
        </div>
      )}

      {total > 20 && (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="pet-form-cancel pet-form-action-button px-4 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Anterior
          </button>
          <span className="rounded-full border border-[#d6c39b] bg-[#fffdf7] px-3.5 py-1 text-xs font-bold text-[#594331]">
            Página {page}
          </span>
          <button
            type="button"
            disabled={page * 20 >= total}
            onClick={() => setPage((p) => p + 1)}
            className="pet-form-cancel pet-form-action-button px-4 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Siguiente
          </button>
        </div>
      )}

      <PetFormModal
        open={formOpen}
        initialPet={editingPet}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSavePet}
      />

      {pairingPet && (
        <DevicePairingModal
          open={Boolean(pairingPet)}
          pet={pairingPet}
          onClose={() => setPairingPet(null)}
          onLinked={() => {
            void queryClient.invalidateQueries({ queryKey: petsKeys.all });
          }}
        />
      )}
    </div>
  );
}
