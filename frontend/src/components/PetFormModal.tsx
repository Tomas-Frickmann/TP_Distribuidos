'use client';

import { ErrorMessage, Field, Form, Formik } from 'formik';
import React, { useState } from 'react';
import { ApiError } from '@/lib/api-client';
import { petFormSchema, type PetFormValues, zodToFormikValidate } from '@/lib/schemas';
import type { CreatePetInput, Pet, UpdatePetInput } from '@/types/api';

interface PetFormModalProps {
  open: boolean;
  initialPet?: Pet | null;
  onClose: () => void;
  onSubmit: (data: CreatePetInput | UpdatePetInput) => Promise<void>;
}

const validatePetForm = zodToFormikValidate(petFormSchema);

function normalizeSpecies(species?: string): PetFormValues['species'] {
  if (species === 'dog' || species === 'cat' || species === 'other') {
    return species;
  }
  return 'dog';
}

export function PetFormModal({ open, initialPet, onClose, onSubmit }: PetFormModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);

  if (!open) return null;

  const initialValues: PetFormValues = {
    name: initialPet?.name ?? '',
    species: normalizeSpecies(initialPet?.species),
    breed: initialPet?.breed ?? '',
    birthDate: initialPet?.birthDate ?? '',
    photoUrl: initialPet?.photoUrl ?? '',
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
      <div className="register-paper pet-form-modal w-full max-w-md shadow-2xl">
        <h2 className="text-lg font-bold tracking-tight text-slate-900">
          {initialPet ? 'Editar mascota' : 'Nueva mascota'}
        </h2>

        <Formik
          enableReinitialize
          initialValues={initialValues}
          validate={validatePetForm}
          onSubmit={async (values, { setSubmitting }) => {
            setServerError(null);
            try {
              const payload: CreatePetInput = {
                name: values.name.trim(),
                species: values.species,
              };
              if (values.breed?.trim()) payload.breed = values.breed.trim();
              if (values.birthDate?.trim()) payload.birthDate = values.birthDate.trim();
              if (values.photoUrl?.trim()) payload.photoUrl = values.photoUrl.trim();

              await onSubmit(payload);
              onClose();
            } catch (err) {
              if (err instanceof ApiError) {
                setServerError(err.errors?.map((item) => item.message).join(' · ') || err.detail);
              } else {
                setServerError('No se pudo guardar la mascota');
              }
            } finally {
              setSubmitting(false);
            }
          }}
        >
          {({ errors, touched, isSubmitting }) => (
            <Form className="mt-4 space-y-3.5" noValidate>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Nombre *</label>
                <Field
                  name="name"
                  type="text"
                  placeholder="Ej: Firulais"
                  className={`mt-1.5 w-full rounded-xl border bg-slate-50/70 px-3.5 py-2 text-sm transition focus:bg-white focus:outline-none focus:ring-2 ${
                    touched.name && errors.name
                      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                      : 'border-slate-200 focus:border-sky-400 focus:ring-sky-100'
                  }`}
                />
                <ErrorMessage
                  name="name"
                  component="p"
                  className="mt-1 text-[11px] font-medium text-rose-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Especie *</label>
                <Field
                  as="select"
                  name="species"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm transition focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100"
                >
                  <option value="dog">Perro (dog)</option>
                  <option value="cat">Gato (cat)</option>
                  <option value="other">Otro (other)</option>
                </Field>
                <ErrorMessage
                  name="species"
                  component="p"
                  className="mt-1 text-[11px] font-medium text-rose-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Raza (opcional)
                </label>
                <Field
                  name="breed"
                  type="text"
                  placeholder="Ej: Mestizo"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm transition focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100"
                />
                <ErrorMessage
                  name="breed"
                  component="p"
                  className="mt-1 text-[11px] font-medium text-rose-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Fecha de nacimiento (opcional)
                </label>
                <Field
                  name="birthDate"
                  type="date"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm transition focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  URL de foto (opcional)
                </label>
                <Field
                  name="photoUrl"
                  type="url"
                  placeholder="https://..."
                  className={`mt-1.5 w-full rounded-xl border bg-slate-50/70 px-3.5 py-2 text-sm transition focus:bg-white focus:outline-none focus:ring-2 ${
                    touched.photoUrl && errors.photoUrl
                      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                      : 'border-slate-200 focus:border-sky-400 focus:ring-sky-100'
                  }`}
                />
                <ErrorMessage
                  name="photoUrl"
                  component="p"
                  className="mt-1 text-[11px] font-medium text-rose-600"
                />
              </div>

              {serverError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                  {serverError}
                </p>
              )}

              <div className="pet-form-actions flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="pet-form-cancel pet-form-action-button"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="register-submit pet-form-action-button"
                >
                  {isSubmitting ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </Form>
          )}
        </Formik>
      </div>
    </div>
  );
}
