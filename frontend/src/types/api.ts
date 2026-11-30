export interface ProblemFieldError {
  field: string;
  message: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
  errors?: ProblemFieldError[];
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
  };
}

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string | null;
}

export interface AuthResponse {
  accessToken: string;
  tokenType?: string;
  expiresIn: number;
  refreshToken?: string;
  user?: User;
}

export interface RefreshResponse {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
}

export interface Pet {
  id: string;
  name: string;
  species: string;
  breed?: string | null;
  birthDate?: string | null;
  photoUrl?: string | null;
  deviceId: string | null;
  isLost?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePetInput {
  name: string;
  species: string;
  breed?: string;
  birthDate?: string;
  photoUrl?: string;
}

export interface UpdatePetInput {
  name?: string;
  species?: string;
  breed?: string | null;
  birthDate?: string | null;
  photoUrl?: string | null;
}

export interface PairingCodeResponse {
  code: string;
  expiresAt: string;
}

export interface DeviceSummary {
  deviceId: string;
  productId: string;
  name: string;
  online: boolean;
  lastSeenAt: string | null;
  petId?: string | null;
  uid?: string;
  createdAt?: string;
  connection?: 'mqtt' | 'ble-bridge';
}

export interface EmbedTokenResponse {
  token: string;
  expiresAt: string;
  deviceId?: string;
}

export interface CapabilitiesResponse {
  apiVersion: string;
  variants: string[];
}

export interface DeclareLostInput {
  shareContactPhone?: boolean;
}

export interface DeclareLostResponse {
  petId: string;
  isLost: true;
  publicToken: string;
  publicUrl: string;
  startedAt: string;
  shareContactPhone?: boolean;
  collarCommandSent?: boolean;
}

export interface LostPetSighting {
  id: string;
  lat: number;
  lon: number;
  note: string | null;
  reporterName: string | null;
  reporterContact?: string | null;
  createdAt: string;
}

export interface CreateSightingInput {
  lat: number;
  lon: number;
  note?: string;
  reporterName?: string;
  reporterContact?: string;
}

export interface ResendAlertResponse {
  petId: string;
  collarCommandSent: boolean;
}

export interface ActiveLostPetResponse {
  petId: string;
  isLost: true;
  publicToken: string;
  publicUrl: string;
  startedAt: string;
  shareContactPhone?: boolean;
  sightings?: LostPetSighting[];
}

export interface MarkFoundResponse {
  petId: string;
  isLost: false;
  collarCommandSent?: boolean;
}

export interface PublicLostPetStatus {
  online: boolean;
  lastSeenAt: string | null;
  dps: Record<string, { value: unknown; ts: string }>;
}

export interface PublicLostPetResponse {
  pet: {
    id: string;
    name: string;
    species: string;
    breed: string | null;
    photoUrl: string | null;
    isLost: boolean;
  };
  startedAt: string;
  status: PublicLostPetStatus | null;
  sightings?: LostPetSighting[];
  // Campos opcionales por compatibilidad si el frontend se conecta a otro backend
  embedToken?: string;
  deviceId?: string;
  ownerName?: string;
  contactPhone?: string;
}
