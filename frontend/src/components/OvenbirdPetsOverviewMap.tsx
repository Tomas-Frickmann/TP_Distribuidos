'use client';
import React, { useCallback, useMemo, useRef } from 'react';
import {
    BatteryIndicator,
    DeviceMap,
    OnlineBadge,
    OvenbirdProvider,
    useDeviceStatus,
    type EmbedDevice,
} from '@ovenbird/react';
import { devicesApi } from '@/lib/endpoints';
import type { Pet } from '@/types/api';

interface OvenbirdPetsOverviewMapProps {
    pets: Pet[];
    selectedDeviceId: string | null;
    onSelectDevice: (deviceId: string) => void;

}
const SelectedPetLiveStatus = React.memo(function
    SelectedPetLiveStatus({
        petName,
        deviceId,
    }: {
        petName: string;
        deviceId: string;
    }) {
    const { status, online, loading, error } = useDeviceStatus(deviceId);
    const batteryRaw = status?.dps?.battery_pct?.value;
    const batteryPct = typeof batteryRaw === 'number' ? batteryRaw : null;
    return (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6c39b] bg-[#fffdf7] px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-extrabold text-[#3e2b21]">{petName}</span>
                {loading ? (
                    <span className="text-xs font-medium text-[#76634f]">Consultando estado...</span>
                ) : error ? (
                    <span className="text-xs font-semibold text-rose-700">Error al leer estado</span>
                ) : (
                    <>
                        <OnlineBadge online={online} lastSeenAt={status?.lastSeenAt ?? null} />
                        <BatteryIndicator pct={batteryPct} />
                    </>
                )}
            </div>
            <span className="font-mono text-xs text-[#8a653d]">Device: {deviceId}</span>
        </div>

    );
});
function OverviewMapContent({
    pets,
    deviceIds,
    selectedDeviceId,
    onSelectDevice,
}: {
    pets: Pet[];
    deviceIds: string[];
    selectedDeviceId: string | null;
    onSelectDevice: (deviceId: string) => void;
}) {
    const petByDeviceId = useMemo(() => {
        const map = new Map<string, Pet>();
        for (const pet of pets) {
            if (pet.deviceId) {
                map.set(pet.deviceId, pet);
            }
        }
        return map;
    }, [pets]);

    const selectedPet = selectedDeviceId ? petByDeviceId.get(selectedDeviceId) : undefined;

    const renderPopup = useCallback(
        (device: EmbedDevice) => {
            const pet = petByDeviceId.get(device.deviceId);
            return (
                <div className="text-xs">
                    <p className="font-bold text-[#3e2b21]">{pet?.name ?? device.name}</p>
                    {pet && (
                        <p className="text-[#6b4c32]">
                            {pet.species}
                            {pet.breed ? ` · ${pet.breed}` : ''}
                        </p>
                    )}
                    {pet?.isLost && <p className="mt-1 font-bold text-rose-700">PERDIDA</p>}
                </div>
            );
        },
        [petByDeviceId],
    );

    return (
        <div className="space-y-3">
            {selectedDeviceId && selectedPet && (
                <SelectedPetLiveStatus petName={selectedPet.name} deviceId={selectedDeviceId} />
            )}

            <div className="relative z-0 isolate overflow-hidden rounded-xl border border-[#d6c39b] bg-[#fffdf7]">
                <DeviceMap
                    deviceIds={deviceIds}
                    followDeviceId={selectedDeviceId ?? undefined}
                    height={480}
                    onMarkerClick={onSelectDevice}
                    renderPopup={renderPopup}
                />
            </div>
        </div>
    );
}

export function OvenbirdPetsOverviewMap({
    pets,
    selectedDeviceId,
    onSelectDevice,
}: OvenbirdPetsOverviewMapProps) {
    const ovenbirdUrl =
        process.env.NEXT_PUBLIC_OVENBIRD_URL ?? 'https://iotplatform.ovenbirdconsulting.com.ar';

    const deviceIds = useMemo(
        () => pets.map((p) => p.deviceId).filter((id): id is string => Boolean(id)),
        [pets],
    );
    const deviceIdsKey = deviceIds.join(',');

    const deviceIdsRef = useRef<string[]>(deviceIds);
    deviceIdsRef.current = deviceIds;

    const getToken = useCallback(async () => {
        const res = await devicesApi.createEmbedToken({
            deviceIds: deviceIdsRef.current,
            ttlS: 900,
        });
        return res.token;
    }, [deviceIdsKey]);

    if (deviceIds.length === 0) {
        return null;
    }

    return (
        <OvenbirdProvider key={deviceIdsKey} baseUrl={ovenbirdUrl} getToken={getToken}>
            <OverviewMapContent
                pets={pets}
                deviceIds={deviceIds}
                selectedDeviceId={selectedDeviceId}
                onSelectDevice={onSelectDevice}
            />
        </OvenbirdProvider>
    );
}