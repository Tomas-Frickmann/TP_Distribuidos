'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { petsApi } from '@/lib/endpoints';
import type { CreatePetInput, UpdatePetInput } from '@/types/api';

export const petsKeys = {
  all: ['pets'] as const,
  list: (page: number, limit: number) => ['pets', 'list', page, limit] as const,
  detail: (petId: string) => ['pets', 'detail', petId] as const,
  activeLost: (petId: string) => ['pets', 'activeLost', petId] as const,
};

export function usePetsList(page: number, limit = 20, enabled = true) {
  return useQuery({
    queryKey: petsKeys.list(page, limit),
    queryFn: () => petsApi.list(page, limit),
    enabled,
  });
}

export function useCreatePetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePetInput) => petsApi.create(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: petsKeys.all });
    },
  });
}

export function useUpdatePetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ petId, input }: { petId: string; input: UpdatePetInput }) =>
      petsApi.update(petId, input),
    onSuccess: async (updated) => {
      queryClient.setQueryData(petsKeys.detail(updated.id), updated);
      await queryClient.invalidateQueries({ queryKey: petsKeys.all });
    },
  });
}

export function useDeletePetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (petId: string) => petsApi.remove(petId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: petsKeys.all });
    },
  });
}
