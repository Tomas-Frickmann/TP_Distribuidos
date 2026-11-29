'use client';

import { ErrorMessage, Field, Form, Formik } from 'formik';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { PasswordInput } from '@/components/PasswordInput';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api-client';
import { registerSchema, type RegisterFormValues, zodToFormikValidate } from '@/lib/schemas';

const validateRegister = zodToFormikValidate(registerSchema);

export default function RegisterPage() {
  const router = useRouter();
  const { user, isLoading, register } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user) {
      router.replace('/');
    }
  }, [isLoading, user, router]);

  const initialValues: RegisterFormValues = {
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  };

  return (
    <div className="auth-page register-page mx-auto mt-4 max-w-md sm:mt-8">
      <div className="register-paper">
        <Image
          className="register-puppy"
          src="/images/register-puppy-cutout.png"
          alt=""
          aria-hidden="true"
          width={838}
          height={728}
        />
        <div className="register-heading">
          <h1>Crear cuenta</h1>
        </div>

        <Formik
          initialValues={initialValues}
          validate={validateRegister}
          onSubmit={async (values, { setSubmitting }) => {
            setServerError(null);
            try {
              await register({
                name: values.name.trim(),
                email: values.email.trim(),
                password: values.password,
                phone: values.phone?.trim() || undefined,
              });
              router.push('/');
            } catch (err) {
              if (err instanceof ApiError) {
                setServerError(err.errors?.map((item) => item.message).join(' · ') || err.detail);
              } else {
                setServerError('No se pudo completar el registro');
              }
            } finally {
              setSubmitting(false);
            }
          }}
        >
          {({ values, errors, touched, isSubmitting, setFieldValue, handleBlur }) => (
            <Form className="register-form" noValidate>
              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700">
                  Nombre *
                </label>
                <Field
                  id="reg-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Tu nombre"
                  className={`mt-1.5 w-full rounded-xl border bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:bg-white focus:outline-none focus:ring-2 ${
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
                <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                  Email *
                </label>
                <Field
                  id="reg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="tu@email.com"
                  className={`mt-1.5 w-full rounded-xl border bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:bg-white focus:outline-none focus:ring-2 ${
                    touched.email && errors.email
                      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                      : 'border-slate-200 focus:border-sky-400 focus:ring-sky-100'
                  }`}
                />
                <ErrorMessage
                  name="email"
                  component="p"
                  className="mt-1 text-[11px] font-medium text-rose-600"
                />
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700">
                    Teléfono
                  </label>
                  <span className="text-[11px] text-slate-400">Opcional</span>
                </div>
                <Field
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+5491112345678"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-sky-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-100"
                />
                <ErrorMessage
                  name="phone"
                  component="p"
                  className="mt-1 text-[11px] font-medium text-rose-600"
                />
              </div>

              <div>
                <PasswordInput
                  id="reg-password"
                  name="password"
                  label="Contraseña *"
                  hint="Mín. 8 caracteres"
                  autoComplete="new-password"
                  placeholder="Creá una contraseña"
                  value={values.password}
                  onChange={(val) => {
                    void setFieldValue('password', val);
                  }}
                  onBlur={handleBlur}
                  hasError={Boolean(touched.password && errors.password)}
                />
                <ErrorMessage
                  name="password"
                  component="p"
                  className="mt-1 text-[11px] font-medium text-rose-600"
                />
              </div>

              <div>
                <PasswordInput
                  id="reg-confirm-password"
                  name="confirmPassword"
                  label="Confirmar contraseña *"
                  autoComplete="new-password"
                  placeholder="Repetí la contraseña"
                  value={values.confirmPassword}
                  onChange={(val) => {
                    void setFieldValue('confirmPassword', val);
                  }}
                  onBlur={handleBlur}
                  hasError={Boolean(touched.confirmPassword && errors.confirmPassword)}
                />
                <ErrorMessage
                  name="confirmPassword"
                  component="p"
                  className="mt-1.5 text-[11px] font-medium text-rose-600"
                />
              </div>

              {serverError && (
                <p className="register-error rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {serverError}
                </p>
              )}

              <button type="submit" disabled={isSubmitting} className="register-submit">
                {isSubmitting ? 'Registrando...' : 'Crear cuenta'}
              </button>
            </Form>
          )}
        </Formik>

        <p className="register-login text-center text-xs text-slate-500">
          ¿Ya tenés cuenta?{' '}
          <Link href="/login" className="font-semibold text-sky-600 hover:text-sky-700 hover:underline">
            Ingresá acá
          </Link>
        </p>
      </div>
    </div>
  );
}
