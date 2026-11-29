import { z } from 'zod';

/**
 * Adaptador liviano de Zod para la prop `validate` de Formik.
 * Compatible con Zod v3 y v4 sin dependencias extra.
 */
export function zodToFormikValidate<T>(schema: z.ZodType<T>) {
  return (values: unknown): Record<string, string> => {
    const result = schema.safeParse(values);
    if (result.success) {
      return {};
    }

    const errors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0];
      if (typeof key === 'string' && !errors[key]) {
        errors[key] = issue.message;
      }
    }
    return errors;
  };
}

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Ingresá tu email').email('Ingresá un email válido'),
  password: z.string().min(1, 'Ingresá tu contraseña'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Ingresá tu nombre (mínimo 2 caracteres)'),
    email: z.string().trim().min(1, 'Ingresá tu email').email('Ingresá un email válido'),
    phone: z.string().trim().max(30, 'Teléfono demasiado largo').optional().or(z.literal('')),
    password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
    confirmPassword: z.string().min(1, 'Confirmá tu contraseña'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Las contraseñas no coinciden.',
    path: ['confirmPassword'],
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;

export const petFormSchema = z.object({
  name: z.string().trim().min(1, 'Ingresá el nombre de tu mascota').max(80, 'Máximo 80 caracteres'),
  species: z.enum(['dog', 'cat', 'other'], {
    message: 'Seleccioná una especie válida',
  }),
  breed: z.string().trim().max(80, 'Máximo 80 caracteres').optional().or(z.literal('')),
  birthDate: z.string().trim().optional().or(z.literal('')),
  photoUrl: z
    .string()
    .trim()
    .refine((val) => val === '' || /^https?:\/\/.+/i.test(val), {
      message: 'Ingresá una URL válida (http:// o https://)',
    })
    .optional()
    .or(z.literal('')),
});

export type PetFormValues = z.infer<typeof petFormSchema>;
