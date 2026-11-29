'use client';

import React, { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api-client';
import { devicesApi, petsApi } from '@/lib/endpoints';
import type { DeviceSummary, PairingCodeResponse, Pet } from '@/types/api';

interface DevicePairingModalProps {
  open: boolean;
  pet: Pet;
  onClose: () => void;
  onLinked: (updatedPet: Pet) => void;
}

export function DevicePairingModal({ open, pet, onClose, onLinked }: DevicePairingModalProps) {
  const [pairingCode, setPairingCode] = useState<PairingCodeResponse | null>(null);
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [loadingCode, setLoadingCode] = useState(false);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDevices = async () => {
    setLoadingDevices(true);
    setError(null);
    try {
      const res = await devicesApi.listDevices(1, 20);
      setDevices(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'No se pudieron listar dispositivos');
    } finally {
      setLoadingDevices(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setPairingCode(null);
    setError(null);
    void loadDevices();
  }, [open]);

  if (!open) return null;

  const handleGenerateCode = async () => {
    setLoadingCode(true);
    setError(null);
    try {
      const res = await devicesApi.createPairingCode(`Collar de ${pet.name}`);
      setPairingCode(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'No se pudo generar el código');
    } finally {
      setLoadingCode(false);
    }
  };

  const handleAssign = async (deviceId: string) => {
    setAssigningId(deviceId);
    setError(null);
    try {
      const updated = await petsApi.assignDevice(pet.id, deviceId);
      onLinked(updated);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'No se pudo vincular el dispositivo');
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
      <div className="register-paper lost-pet-paper pet-form-modal w-full max-w-lg shadow-2xl">
        <h2 className="text-lg font-extrabold tracking-tight text-[#3e2b21]">
          Vincular collar a {pet.name}
        </h2>
        <p className="mt-1 text-xs font-medium text-[#6b4c32]">
          Generá un código de 6 dígitos e ingresalo en la app móvil Ovenbird Smart.
        </p>

        <div className="mt-4 rounded-xl border border-[#d6c39b] bg-[#fffdf7] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#8a653d]">Código de emparejamiento</p>
              {pairingCode ? (
                <p className="mt-1 font-mono text-2xl font-extrabold tracking-widest text-[#079bd3]">
                  {pairingCode.code}
                </p>
              ) : (
                <p className="mt-1 text-xs text-[#76634f]">Vigencia de 10 minutos al generarlo</p>
              )}
            </div>
            <button
              type="button"
              onClick={handleGenerateCode}
              disabled={loadingCode}
              className="register-submit dashboard-compact-button px-3.5 text-xs"
            >
              {loadingCode ? 'Generando...' : 'Generar código'}
            </button>
          </div>
          {pairingCode && (
            <p className="mt-2 text-[11px] font-medium text-[#76634f]">
              Expira: {new Date(pairingCode.expiresAt).toLocaleString()}
            </p>
          )}
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#3e2b21]">Dispositivos disponibles</h3>
            <button
              type="button"
              onClick={loadDevices}
              disabled={loadingDevices}
              className="text-xs font-bold text-[#087da8] hover:underline disabled:opacity-50"
            >
              {loadingDevices ? 'Buscando...' : 'Actualizar lista'}
            </button>
          </div>

          <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
            {devices.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#b8a47d] bg-[#fffdf7]/80 p-4 text-center text-xs font-medium text-[#76634f]">
                No hay dispositivos visibles.
              </p>
            ) : (
              devices.map((dev) => {
                const isAlreadyLinked = Boolean(dev.petId);
                return (
                  <div
                    key={dev.deviceId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#d6c39b] bg-[#fffdf7] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#3e2b21]">{dev.name}</p>
                      <p className="text-xs font-medium text-[#76634f]">
                        ID: {dev.deviceId} · {dev.online ? 'Online' : 'Offline'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAssign(dev.deviceId)}
                      disabled={isAlreadyLinked || assigningId === dev.deviceId}
                      className={`lost-call-button dashboard-compact-pill ${
                        isAlreadyLinked ? 'cursor-not-allowed opacity-60' : ''
                      }`}
                    >
                      {isAlreadyLinked
                        ? 'Ya vinculado'
                        : assigningId === dev.deviceId
                          ? 'Vinculando...'
                          : 'Vincular'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {error && (
          <p className="register-error mt-3 rounded-xl border px-3.5 py-2 text-xs font-semibold text-rose-800">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="pet-form-cancel pet-form-action-button px-4"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
