'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { capabilitiesApi } from '@/lib/endpoints';

interface CapabilitiesContextValue {
  apiVersion: string;
  variants: string[];
  isLoaded: boolean;
  hasVariant: (variant: string) => boolean;
}

const CapabilitiesContext = createContext<CapabilitiesContextValue>({
  apiVersion: '1',
  variants: [],
  isLoaded: false,
  hasVariant: () => false,
});

export function CapabilitiesProvider({ children }: { children: React.ReactNode }) {
  const [apiVersion, setApiVersion] = useState('1');
  const [variants, setVariants] = useState<string[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    capabilitiesApi
      .getCapabilities()
      .then((res) => {
        if (!active) return;
        setApiVersion(res.apiVersion ?? '1');
        setVariants(Array.isArray(res.variants) ? res.variants : []);
      })
      .catch(() => {
        if (!active) return;
        setVariants([]);
      })
      .finally(() => {
        if (active) setIsLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const hasVariant = useCallback((variant: string) => variants.includes(variant), [variants]);

  const value = useMemo<CapabilitiesContextValue>(
    () => ({ apiVersion, variants, isLoaded, hasVariant }),
    [apiVersion, variants, isLoaded, hasVariant],
  );

  return (
    <CapabilitiesContext.Provider value={value}>{children}</CapabilitiesContext.Provider>
  );
}

export function useCapabilities(): CapabilitiesContextValue {
  return useContext(CapabilitiesContext);
}
