'use client';

import React, { useCallback, useMemo, useRef } from 'react';
import {
  BatteryIndicator,
  DeviceMap,
  OnlineBadge,
  OvenbirdProvider,
  useDeviceStatus,
} from '@ovenbird/react';
import { devicesApi } from '@/lib/endpoints';

const DeviceLiveTelemetry = React.memo(function DeviceLiveTelemetry({
  deviceId,
}: {
  deviceId: string;
}) {
  const { status, online } = useDeviceStatus(deviceId);
  const batteryRaw = status?.dps?.battery_pct?.value;
  const batteryPct = typeof batteryRaw === 'number' ? batteryRaw : null;
  const deviceIds = useMemo(() => [deviceId], [deviceId]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6c39b] bg-[#fffdf7] px-4 py-3">
        <div className="flex items-center gap-3">
          <OnlineBadge online={online} lastSeenAt={status?.lastSeenAt ?? null} />
          <BatteryIndicator pct={batteryPct} />
        </div>
        <span className="font-mono text-xs text-[#8a653d]">Device: {deviceId}</span>
      </div>

      <div className="relative z-0 isolate overflow-hidden rounded-xl border border-[#d6c39b] bg-[#fffdf7]">
        <DeviceMap deviceIds={deviceIds} followDeviceId={deviceId} height={340} />
      </div>
    </div>
  );
});

export function OvenbirdPetMap({ petId, deviceId }: { petId: string; deviceId: string }) {
  const ovenbirdUrl =
    process.env.NEXT_PUBLIC_OVENBIRD_URL ?? 'https://iotplatform.ovenbirdconsulting.com.ar';

  const getToken = useCallback(async () => {
    const res = await devicesApi.createEmbedToken({
      petId,
      deviceId,
      deviceIds: [deviceId],
      ttlS: 900,
    });
    return res.token;
  }, [petId, deviceId]);

  return (
    <OvenbirdProvider baseUrl={ovenbirdUrl} getToken={getToken}>
      <DeviceLiveTelemetry deviceId={deviceId} />
    </OvenbirdProvider>
  );
}

export const OvenbirdPublicPetMap = React.memo(function OvenbirdPublicPetMap({
  deviceId,
  embedToken,
}: {
  deviceId: string;
  embedToken: string;
}) {
  const ovenbirdUrl =
    process.env.NEXT_PUBLIC_OVENBIRD_URL ?? 'https://iotplatform.ovenbirdconsulting.com.ar';

  const tokenRef = useRef(embedToken);
  tokenRef.current = embedToken;

  const getToken = useCallback(async () => tokenRef.current, []);

  return (
    <OvenbirdProvider baseUrl={ovenbirdUrl} getToken={getToken}>
      <DeviceLiveTelemetry deviceId={deviceId} />
    </OvenbirdProvider>
  );
});
