'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lostPetApi, petsApi } from '@/lib/endpoints';
import type { DeclareLostInput, Pet } from '@/types/api';
import { petsKeys } from './usePets';

export function usePetDetail(petId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: petsKeys.detail(petId ?? ''),
    queryFn: () => petsApi.getById(petId!),
    enabled: Boolean(petId) && enabled,
    retry: false,
  });
}

export function useActiveLostReport(petId: string | undefined, enabled = false) {
  return useQuery({
    queryKey: petsKeys.activeLost(petId ?? ''),
    queryFn: () => lostPetApi.getActiveLost(petId!),
    enabled: Boolean(petId) && enabled,
    retry: false,
  });
}

export function useDeclareLostMutation(petId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input?: DeclareLostInput) => lostPetApi.declareLost(petId, input),
    onSuccess: async (res) => {
      queryClient.setQueryData<Pet | undefined>(petsKeys.detail(petId), (prev) =>
        prev ? { ...prev, isLost: true } : prev,
      );
      queryClient.setQueryData(petsKeys.activeLost(petId), {
        publicToken: res.publicToken,
        publicUrl: res.publicUrl,
        startedAt: res.startedAt,
        shareContactPhone: res.shareContactPhone,
        sightings: [],
      });
      await queryClient.invalidateQueries({ queryKey: petsKeys.all });
    },
  });
}

export function useMarkFoundMutation(petId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => lostPetApi.markFound(petId),
    onSuccess: async () => {
      queryClient.setQueryData<Pet | undefined>(petsKeys.detail(petId), (prev) =>
        prev ? { ...prev, isLost: false } : prev,
      );
      queryClient.removeQueries({ queryKey: petsKeys.activeLost(petId) });
      await queryClient.invalidateQueries({ queryKey: petsKeys.all });
    },
  });
}

export function useResendLostAlertMutation(petId: string) {
  return useMutation({
    mutationFn: () => lostPetApi.resendAlert(petId),
  });
}

export function useUnlinkDeviceMutation(petId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => petsApi.unlinkDevice(petId),
    onSuccess: async (updated) => {
      if (updated) {
        queryClient.setQueryData(petsKeys.detail(petId), updated);
      } else {
        queryClient.setQueryData<Pet | undefined>(petsKeys.detail(petId), (prev) =>
          prev ? { ...prev, deviceId: null } : prev,
        );
      }
      await queryClient.invalidateQueries({ queryKey: petsKeys.all });
    },
  });
}
