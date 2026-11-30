import { apiRequest } from '@/lib/api-client';
import type {
  ActiveLostPetResponse,
  AuthResponse,
  CapabilitiesResponse,
  CreatePetInput,
  CreateSightingInput,
  DeclareLostInput,
  DeclareLostResponse,
  DeviceSummary,
  EmbedTokenResponse,
  LostPetSighting,
  MarkFoundResponse,
  PaginatedResponse,
  PairingCodeResponse,
  Pet,
  PublicLostPetResponse,
  ResendAlertResponse,
  UpdatePetInput,
  User,
} from '@/types/api';

export const capabilitiesApi = {
  getCapabilities(): Promise<CapabilitiesResponse> {
    return apiRequest<CapabilitiesResponse>('/capabilities', { auth: false });
  },
};

export const authApi = {
  register(body: {
    email: string;
    password: string;
    name: string;
    phone?: string;
  }): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(body),
    });
  },
  login(body: { email: string; password: string }): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(body),
    });
  },
  //#########################################################################################
  logout(refreshToken: string): Promise<{ success: true }> {
    return apiRequest<{ success: true }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
    //#########################################################################################
  },
  me(): Promise<User> {
    return apiRequest<User>('/auth/me');
  },
};

export const petsApi = {
  list(page = 1, limit = 20): Promise<PaginatedResponse<Pet>> {
    return apiRequest<PaginatedResponse<Pet>>(`/pets?page=${page}&limit=${limit}`);
  },
  create(body: CreatePetInput): Promise<Pet> {
    return apiRequest<Pet>('/pets', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  getById(petId: string): Promise<Pet> {
    return apiRequest<Pet>(`/pets/${encodeURIComponent(petId)}`);
  },
  update(petId: string, body: UpdatePetInput): Promise<Pet> {
    return apiRequest<Pet>(`/pets/${encodeURIComponent(petId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
  remove(petId: string): Promise<{ success: true } | void> {
    return apiRequest<{ success: true } | void>(`/pets/${encodeURIComponent(petId)}`, {
      method: 'DELETE',
    });
  },
  assignDevice(petId: string, deviceId: string): Promise<Pet> {
    return apiRequest<Pet>(`/pets/${encodeURIComponent(petId)}/device`, {
      method: 'PUT',
      body: JSON.stringify({ deviceId }),
    });
  },
  unlinkDevice(petId: string): Promise<Pet | void> {
    return apiRequest<Pet | void>(`/pets/${encodeURIComponent(petId)}/device`, {
      method: 'DELETE',
    });
  },
};

export const devicesApi = {
  createPairingCode(label?: string): Promise<PairingCodeResponse> {
    return apiRequest<PairingCodeResponse>('/pairing-codes', {
      method: 'POST',
      body: JSON.stringify(label ? { label } : {}),
    });
  },
  listDevices(
    page = 1,
    limit = 20,
  ): Promise<{ data: DeviceSummary[]; meta?: { page: number; limit: number; total: number } }> {
    return apiRequest<{ data: DeviceSummary[]; meta?: { page: number; limit: number; total: number } }>(
      `/devices?page=${page}&limit=${limit}`,
    );
  },
  createEmbedToken(body: {
    petId?: string;
    deviceId?: string;
    deviceIds?: string[];
    ttlS?: number;
  }): Promise<EmbedTokenResponse> {
    return apiRequest<EmbedTokenResponse>('/embed-token', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
};

export const lostPetApi = {
  getActiveLost(petId: string): Promise<ActiveLostPetResponse> {
    return apiRequest<ActiveLostPetResponse>(`/pets/${encodeURIComponent(petId)}/lost`);
  },
  declareLost(petId: string, body?: DeclareLostInput): Promise<DeclareLostResponse> {
    return apiRequest<DeclareLostResponse>(`/pets/${encodeURIComponent(petId)}/lost`, {
      method: 'POST',
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  },
  resendAlert(petId: string): Promise<ResendAlertResponse> {
    return apiRequest<ResendAlertResponse>(`/pets/${encodeURIComponent(petId)}/lost/resend-alert`, {
      method: 'POST',
    });
  },
  markFound(petId: string): Promise<MarkFoundResponse> {
    return apiRequest<MarkFoundResponse>(`/pets/${encodeURIComponent(petId)}/lost`, {
      method: 'DELETE',
    });
  },
  getPublicLostPet(token: string): Promise<PublicLostPetResponse> {
    return apiRequest<PublicLostPetResponse>(`/public/lost-pet/${encodeURIComponent(token)}`, {
      auth: false,
    });
  },
  reportPublicSighting(token: string, body: CreateSightingInput): Promise<LostPetSighting> {
    return apiRequest<LostPetSighting>(
      `/public/lost-pet/${encodeURIComponent(token)}/sightings`,
      {
        method: 'POST',
        auth: false,
        body: JSON.stringify(body),
      },
    );
  },
};
