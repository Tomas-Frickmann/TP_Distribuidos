'use client';

import { ErrorMessage, Field, Form, Formik } from 'formik';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { PasswordInput } from '@/components/PasswordInput';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api-client';
import { loginSchema, type LoginFormValues, zodToFormikValidate } from '@/lib/schemas';

const validateLogin = zodToFormikValidate(loginSchema);

export default function LoginPage() {
  const router = useRouter();
  const { user, isLoading, login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user) {
      router.replace('/');
    }
  }, [isLoading, user, router]);

  const initialValues: LoginFormValues = {
    email: '',
    password: '',
  };

  return (
    <div className="auth-page mx-auto mt-8 max-w-md sm:mt-14">
      <div className="login-branding">
        <div className="login-sign">
            <svg
              className="login-sign-wood"
              viewBox="0 0 293 115"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="login-sign-wood-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#fff4d9" />
                  <stop offset="0.55" stopColor="#f4e4c2" />
                  <stop offset="1" stopColor="#ead4ad" />
                </linearGradient>
                <clipPath id="login-sign-wood-clip">
                  <path d="M15 45C15 38 22 33 32 33C35 25 43 20 53 21C58 13 67 11 77 14C83 7 94 6 103 11C111 3 124 3 133 10C142 3 154 4 162 11C172 5 185 7 191 14C202 8 215 10 220 19C232 15 246 20 247 30C259 28 270 34 269 44C280 45 286 52 282 61C288 68 284 76 274 79C272 86 265 90 255 91L254 98L40 98C38 91 35 86 29 84C19 83 13 76 15 68C7 65 6 57 11 52C8 49 10 46 15 45Z" />
                </clipPath>
              </defs>
              <path
                d="M15 45C15 38 22 33 32 33C35 25 43 20 53 21C58 13 67 11 77 14C83 7 94 6 103 11C111 3 124 3 133 10C142 3 154 4 162 11C172 5 185 7 191 14C202 8 215 10 220 19C232 15 246 20 247 30C259 28 270 34 269 44C280 45 286 52 282 61C288 68 284 76 274 79C272 86 265 90 255 91L254 98L40 98C38 91 35 86 29 84C19 83 13 76 15 68C7 65 6 57 11 52C8 49 10 46 15 45Z"
                fill="#76502f"
                stroke="#533a27"
                strokeWidth="5"
              />
              <path
                d="M15 45C15 38 22 33 32 33C35 25 43 20 53 21C58 13 67 11 77 14C83 7 94 6 103 11C111 3 124 3 133 10C142 3 154 4 162 11C172 5 185 7 191 14C202 8 215 10 220 19C232 15 246 20 247 30C259 28 270 34 269 44C280 45 286 52 282 61C288 68 284 76 274 79C272 86 265 90 255 91L254 98L40 98C38 91 35 86 29 84C19 83 13 76 15 68C7 65 6 57 11 52C8 49 10 46 15 45Z"
                transform="translate(4 3) scale(0.97 0.94)"
                fill="url(#login-sign-wood-fill)"
                stroke="#fff4dc"
                strokeWidth="2"
              />
              <g clipPath="url(#login-sign-wood-clip)" fill="none" strokeLinecap="round">
                <g stroke="#946b41" opacity="0.2">
                  <path d="M-5 18C36 14 63 22 101 17S174 12 212 19S270 22 299 15" strokeWidth="1.2" />
                  <path d="M-8 27C32 31 68 24 105 29S177 34 216 27S267 24 301 31" strokeWidth="0.9" />
                  <path d="M-4 37C38 32 70 41 110 36S183 32 221 38S271 42 299 35" strokeWidth="1.1" />
                  <path d="M-7 47C34 51 71 44 108 49S178 54 217 47S269 44 302 51" strokeWidth="0.9" />
                  <path d="M-5 57C38 52 74 61 113 56S184 52 221 58S271 62 299 55" strokeWidth="1.2" />
                  <path d="M-8 67C33 71 71 64 108 69S178 74 216 67S269 64 301 71" strokeWidth="0.9" />
                  <path d="M-5 77C37 72 73 81 112 76S183 72 220 78S270 82 299 75" strokeWidth="1.1" />
                  <path d="M-7 87C34 91 71 84 109 89S178 94 217 87S269 84 301 91" strokeWidth="0.9" />
                </g>
                <g stroke="#fff9e9" opacity="0.3">
                  <path d="M-5 20C36 16 63 24 101 19S174 14 212 21S270 24 299 17" strokeWidth="0.6" />
                  <path d="M-4 39C38 34 70 43 110 38S183 34 221 40S271 44 299 37" strokeWidth="0.6" />
                  <path d="M-5 59C38 54 74 63 113 58S184 54 221 60S271 64 299 57" strokeWidth="0.6" />
                  <path d="M-5 79C37 74 73 83 112 78S183 74 220 80S270 84 299 77" strokeWidth="0.6" />
                </g>
                <g stroke="#946b41" opacity="0.18">
                  <path d="M61 35C66 31 76 31 80 35C84 39 78 43 70 42C63 41 59 38 61 35Z" strokeWidth="0.8" />
                  <path d="M66 35C70 33 76 34 78 36C80 38 76 39 71 39" strokeWidth="0.6" />
                  <path d="M211 75C216 71 226 71 230 75C234 79 228 83 220 82C213 81 209 78 211 75Z" strokeWidth="0.8" />
                  <path d="M216 75C220 73 226 74 228 76C230 78 226 79 221 79" strokeWidth="0.6" />
                </g>
              </g>
            </svg>
            <div className="login-sign-paws" aria-hidden="true">
              <svg
                className="login-sign-paw login-sign-paw-left"
                viewBox="0 0 48 60"
              >
                <g fill="currentColor">
                  <ellipse cx="24" cy="43" rx="10" ry="8" />
                  <ellipse cx="10" cy="31" rx="4" ry="6" transform="rotate(-25 10 31)" />
                  <ellipse cx="20" cy="22" rx="4" ry="6" transform="rotate(-8 20 22)" />
                  <ellipse cx="30" cy="22" rx="4" ry="6" transform="rotate(8 30 22)" />
                  <ellipse cx="39" cy="31" rx="4" ry="6" transform="rotate(25 39 31)" />
                </g>
              </svg>
              <svg
                className="login-sign-paw login-sign-paw-right"
                viewBox="0 0 48 60"
              >
                <g fill="currentColor">
                  <ellipse cx="24" cy="43" rx="10" ry="8" />
                  <ellipse cx="10" cy="31" rx="4" ry="6" transform="rotate(-25 10 31)" />
                  <ellipse cx="20" cy="22" rx="4" ry="6" transform="rotate(-8 20 22)" />
                  <ellipse cx="30" cy="22" rx="4" ry="6" transform="rotate(8 30 22)" />
                  <ellipse cx="39" cy="31" rx="4" ry="6" transform="rotate(25 39 31)" />
                </g>
              </svg>
            </div>
            <div className="login-sign-copy">
              <p className="login-sign-title">¿Han visto a Blue?</p>
            </div>
        </div>
      </div>

      <div className="login-form-card rounded-3xl border border-sky-100/90 bg-white/95 shadow-lg shadow-sky-900/5 backdrop-blur-md">
        <Image
          className="login-greeting-puppy"
          src="/images/login-puppy.png"
          alt=""
          aria-hidden="true"
          width={832}
          height={725}
        />
        <div className="p-7">
          <p className="login-form-tagline">Seguimiento inteligente de mascotas</p>
          <h1 className="text-xl font-bold tracking-tight text-slate-800">Iniciar sesión</h1>
          <p className="login-form-description mt-1 text-xs text-slate-500">
            Ingresá con tu cuenta para ver la ubicación de tus mascotas.
          </p>

          <Formik
            initialValues={initialValues}
            validate={validateLogin}
            onSubmit={async (values, { setSubmitting }) => {
              setServerError(null);
              try {
                await login(values.email.trim(), values.password);
                router.push('/');
              } catch (err) {
                setServerError(err instanceof ApiError ? err.detail : 'No se pudo iniciar sesión');
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {({ values, errors, touched, isSubmitting, setFieldValue, handleBlur }) => (
              <Form className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">
                    Email
                  </label>
                  <Field
                    id="login-email"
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
                  <PasswordInput
                    id="login-password"
                    name="password"
                    label="Contraseña"
                    autoComplete="current-password"
                    placeholder="Tu contraseña"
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

                {serverError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {serverError}
                  </p>
                )}

                <button type="submit" disabled={isSubmitting} className="register-submit w-full">
                  {isSubmitting ? 'Ingresando...' : 'Ingresar'}
                </button>
              </Form>
            )}
          </Formik>

          <p className="mt-6 text-center text-xs text-slate-500">
            ¿No tenés cuenta?{' '}
            <Link href="/register" className="font-semibold text-sky-600 hover:text-sky-700 hover:underline">
              Registrate acá
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
