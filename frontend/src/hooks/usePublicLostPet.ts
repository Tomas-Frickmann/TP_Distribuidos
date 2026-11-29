'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api-client';
import { lostPetApi } from '@/lib/endpoints';
import type { CreateSightingInput, PublicLostPetResponse } from '@/types/api';

export const publicLostPetKeys = {
  byToken: (token: string) => ['publicLostPet', token] as const,
};

export function usePublicLostPet(token: string | undefined) {
  return useQuery({
    queryKey: publicLostPetKeys.byToken(token ?? ''),
    queryFn: () => lostPetApi.getPublicLostPet(token!),
    enabled: Boolean(token),
    retry: false,
    refetchInterval: (query) => {
      const err = query.state.error;
      if (err instanceof ApiError && err.status === 404) {
        return false;
      }
      return 5000;
    },
  });
}

export function useReportSightingMutation(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSightingInput) => lostPetApi.reportPublicSighting(token, input),
    onSuccess: (created) => {
      queryClient.setQueryData<PublicLostPetResponse | undefined>(
        publicLostPetKeys.byToken(token),
        (prev) => (prev ? { ...prev, sightings: [created, ...(prev.sightings ?? [])] } : prev),
      );
    },
  });
}
