'use client';

import React, { useCallback, useEffect, useState } from 'react';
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
  const [copiedCode, setCopiedCode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDevices = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingDevices(true);
      setError(null);
    }
    try {
      const res = await devicesApi.listDevices(1, 20);
      setDevices(res.data);
    } catch (err) {
      if (!silent) {
        setError(err instanceof ApiError ? err.detail : 'No se pudieron listar dispositivos');
      }
    } finally {
      if (!silent) {
        setLoadingDevices(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setPairingCode(null);
    setCopiedCode(false);
    setError(null);
    void loadDevices(false);
  }, [open, loadDevices]);

  // Mientras haya un código activo, refresca la lista automáticamente cada 5 s
  useEffect(() => {
    if (!open || !pairingCode) return;
    const interval = setInterval(() => {
      void loadDevices(true);
    }, 5000);
    return () => clearInterval(interval);
  }, [open, pairingCode, loadDevices]);

  if (!open) return null;

  const handleGenerateCode = async () => {
    setLoadingCode(true);
    setCopiedCode(false);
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

  const handleCopyCode = async () => {
    if (!pairingCode) return;
    await navigator.clipboard.writeText(pairingCode.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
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
      <div className="register-paper lost-pet-paper pet-form-modal max-h-[90vh] w-full max-w-lg overflow-y-auto shadow-2xl">
        <h2 className="text-lg font-extrabold tracking-tight text-[#3e2b21]">
          Vincular collar a {pet.name}
        </h2>
        <p className="mt-1 text-xs font-medium text-[#6b4c32]">
          Generá un código de emparejamiento e ingresalo en la app móvil Ovenbird Smart.
        </p>

        <div className="mt-4 rounded-xl border border-[#d6c39b] bg-[#fffdf7] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#8a653d]">Código de emparejamiento</p>
              {pairingCode ? (
                <div className="mt-1 flex items-center gap-2">
                  <p className="font-mono text-2xl font-extrabold tracking-widest text-[#079bd3]">
                    {pairingCode.code}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="rounded-lg border border-[#d6c39b] bg-white px-2 py-0.5 text-[11px] font-bold text-[#594331] transition hover:border-[#079bd3] hover:text-[#087da8]"
                  >
                    {copiedCode ? 'Copiado ✓' : 'Copiar'}
                  </button>
                </div>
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
            <p className="mt-2 text-xs font-medium text-[#6b4c32]">
              Vencimiento: {new Date(pairingCode.expiresAt).toLocaleString()}
            </p>
          )}

          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-[#e5d5b3] bg-white px-3.5 py-3 text-xs leading-relaxed text-[#594331]">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="mt-0.5 h-4 w-4 shrink-0 text-[#8a653d]"
              aria-hidden="true"
            >
              <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
              <path d="M12 18h.01" />
            </svg>
            <ol className="space-y-1">
              <li>
                1. Abrí la app <strong className="text-[#3e2b21]">Ovenbird Smart</strong> en tu
                celular y elegí agregar dispositivo.
              </li>
              <li>
                2. Conectate por Bluetooth a la unidad del collar e ingresá el código mostrado
                arriba.
              </li>
              <li>
                3. Cuando la app confirme el alta, el dispositivo aparecerá automáticamente abajo
                para asociarlo a <strong className="text-[#3e2b21]">{pet.name}</strong>.
              </li>
            </ol>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#3e2b21]">Dispositivos disponibles</h3>
            <button
              type="button"
              onClick={() => void loadDevices(false)}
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
