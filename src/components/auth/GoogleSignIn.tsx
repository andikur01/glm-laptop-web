'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, CircleUserRound } from 'lucide-react'

export type GgAccount = { email: string; name: string }

const GG_KEY = 'glm_gg_accounts'

export function loadGgAccounts(): GgAccount[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(GG_KEY)
    const list = raw ? (JSON.parse(raw) as GgAccount[]) : []
    return Array.isArray(list) ? list.slice(0, 4) : []
  } catch {
    return []
  }
}

export function saveGgAccount(acc: GgAccount) {
  if (typeof window === 'undefined') return
  try {
    const list = loadGgAccounts().filter((a) => a.email !== acc.email)
    list.unshift(acc)
    window.localStorage.setItem(GG_KEY, JSON.stringify(list.slice(0, 4)))
  } catch {
    /* ignore */
  }
}

const AVATAR_COLORS = ['#1a73e8', '#188038', '#d93025', '#e37400', '#9334e6', '#00897b', '#c5221f', '#3f51b5']

function avatarColor(seed: string) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}

function GLogo({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

function Avatar({ email, name, size = 32 }: { email: string; name: string; size?: number }) {
  const letter = (name || email).trim().charAt(0).toUpperCase() || '?'
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full font-medium text-white"
      style={{ width: size, height: size, background: avatarColor(email), fontSize: size * 0.45 }}
    >
      {letter}
    </span>
  )
}

type Step =
  | { kind: 'choose' }
  | { kind: 'other' }
  | { kind: 'consent'; acc: GgAccount }

/**
 * Pixel-faithful recreation of the Google account chooser + consent screens
 * (light "Choose an account" step, dark "Sign in to ..." consent step).
 * It is a simulation: without real OAuth credentials the chosen identity is
 * what gets sent to our own auth API.
 */
export default function GoogleSignIn({
  open,
  onClose,
  appName,
  loading,
  onSubmit,
}: {
  open: boolean
  onClose: () => void
  appName: string
  loading: boolean
  onSubmit: (acc: GgAccount) => void
}) {
  return (
    <AnimatePresence>
      {open && <GoogleDialog onClose={onClose} appName={appName} loading={loading} onSubmit={onSubmit} />}
    </AnimatePresence>
  )
}

function GoogleDialog({
  onClose,
  appName,
  loading,
  onSubmit,
}: {
  onClose: () => void
  appName: string
  loading: boolean
  onSubmit: (acc: GgAccount) => void
}) {
  const [step, setStep] = useState<Step>({ kind: 'choose' })
  const [accounts] = useState<GgAccount[]>(() => loadGgAccounts())
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')

  const font = { fontFamily: 'var(--font-roboto), Roboto, Arial, sans-serif' }

  return (
    <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-black/60 px-4 py-10"
          onClick={() => !loading && onClose()}
          role="dialog"
          aria-modal="true"
          aria-label="Masuk dengan Google"
        >
          <motion.div
            initial={{ scale: 0.96, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[448px] overflow-hidden rounded-lg shadow-2xl"
            style={font}
          >
            {loading && (
              <div className="absolute inset-x-0 top-0 z-10 h-[3px] overflow-hidden bg-black/5">
                <motion.div
                  className="h-full w-1/3 rounded-full bg-[#0b57d0]"
                  animate={{ x: ['-110%', '340%'] }}
                  transition={{ duration: 1.05, repeat: Infinity, ease: 'easeInOut' }}
                />
              </div>
            )}

            <AnimatePresence mode="wait">
              {step.kind === 'choose' && (
                <motion.div
                  key="choose"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="bg-white text-[#202124]"
                >
                  <div className="flex flex-col items-center px-6 pb-7 pt-8 sm:px-10">
                    <GLogo size={40} />
                    <h1 className="mt-4 text-center text-[22px] leading-[1.4] font-normal">Choose an account</h1>
                    <p className="mt-1 text-center text-[15px]">to continue to {appName}</p>

                    <div className="mt-7 w-full space-y-3" role="list">
                      {accounts.map((a) => (
                        <button
                          key={a.email}
                          type="button"
                          disabled={loading}
                          onClick={() => setStep({ kind: 'consent', acc: a })}
                          className="flex h-[52px] w-full cursor-pointer items-center gap-3 rounded-full border border-[#747775] px-4 text-left transition-colors hover:bg-[#f7f8f8] disabled:opacity-60"
                        >
                          <Avatar email={a.email} name={a.name} />
                          <span className="min-w-0">
                            <span className="block truncate text-[14px] leading-5 text-[#1f1f1f]">{a.name}</span>
                            <span className="block truncate text-[12px] leading-4 text-[#5e5e5e]">{a.email}</span>
                          </span>
                        </button>
                      ))}

                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => setStep({ kind: 'other' })}
                        className="flex h-[52px] w-full cursor-pointer items-center gap-3 rounded-full border border-[#747775] px-4 text-left transition-colors hover:bg-[#f7f8f8] disabled:opacity-60"
                      >
                        <CircleUserRound className="h-8 w-8 shrink-0 text-[#444746]" strokeWidth={1.4} aria-hidden="true" />
                        <span className="text-[14px] text-[#1f1f1f]">Use another account</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#dadce0] px-5 py-3 text-[12px] text-[#444746]">
                    <span>Indonesia</span>
                    <div className="flex items-center gap-4">
                      <span>Help</span>
                      <span>Privacy</span>
                      <span>Terms</span>
                    </div>
                  </div>
                  <p className="bg-white pb-2.5 text-center text-[10px] text-[#a5a5a5]">
                    Tampilan simulasi Google — belum tersambung OAuth asli
                  </p>
                </motion.div>
              )}

              {step.kind === 'other' && (
                <motion.div
                  key="other"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="bg-white text-[#202124]"
                >
                  <div className="px-6 pb-8 pt-6 sm:px-10">
                    <button
                      type="button"
                      onClick={() => setStep({ kind: 'choose' })}
                      className="-ml-2 grid h-9 w-9 cursor-pointer place-items-center rounded-full hover:bg-black/5"
                      aria-label="Kembali"
                    >
                      <ArrowLeft className="h-4.5 w-4.5 text-[#444746]" aria-hidden="true" />
                    </button>

                    <h1 className="mt-4 text-[22px] leading-[1.4] font-normal">Use another account</h1>
                    <p className="mt-1 text-[15px]">to continue to {appName}</p>

                    <form
                      className="mt-7 space-y-5"
                      onSubmit={(e) => {
                        e.preventDefault()
                        const acc = { email: email.trim().toLowerCase(), name: name.trim() }
                        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(acc.email) || acc.name.length < 2) return
                        setStep({ kind: 'consent', acc })
                      }}
                    >
                      <label className="block">
                        <span className="text-[12px] text-[#444746]">Email Google</span>
                        <input
                          type="email"
                          required
                          autoFocus
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="kamu@gmail.com"
                          className="mt-1.5 h-12 w-full rounded-[4px] border border-[#747775] px-3 text-[15px] outline-none transition-colors placeholder:text-[#80868b] focus:border-[#0b57d0] focus:ring-1 focus:ring-[#0b57d0]"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[12px] text-[#444746]">Nama di akun Google</span>
                        <input
                          required
                          minLength={2}
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Nama kamu"
                          className="mt-1.5 h-12 w-full rounded-[4px] border border-[#747775] px-3 text-[15px] outline-none transition-colors placeholder:text-[#80868b] focus:border-[#0b57d0] focus:ring-1 focus:ring-[#0b57d0]"
                        />
                      </label>

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setStep({ kind: 'choose' })}
                          className="h-10 cursor-pointer rounded-full px-5 text-[14px] font-medium text-[#0b57d0] hover:bg-[#0b57d0]/8"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="h-10 cursor-pointer rounded-full bg-[#0b57d0] px-6 text-[14px] font-medium text-white hover:bg-[#0a4cb8]"
                        >
                          Next
                        </button>
                      </div>
                    </form>
                  </div>
                </motion.div>
              )}

              {step.kind === 'consent' && (
                <motion.div
                  key="consent"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="bg-[#1e1f20] text-[#e3e3e3]"
                >
                  <div className="flex flex-col items-center px-6 pb-6 pt-8 text-center sm:px-10">
                    <GLogo size={28} />
                    <h1 className="mt-3 text-[21px] leading-[1.4] font-normal text-[#e3e3e3]">
                      Sign in to {appName}
                    </h1>

                    <div className="mt-7">
                      <Avatar email={step.acc.email} name={step.acc.name} size={40} />
                    </div>
                    <p className="mt-3 text-[14px] text-[#c4c7c5]">
                      This will allow {appName} to:
                    </p>
                    <p className="mt-4 text-[14px] leading-6 text-[#c4c7c5]">
                      See your name, profile picture, and email address
                    </p>

                    <p className="mt-6 text-[13px] leading-5 text-[#c4c7c5]">
                      To continue, {appName} will share your name, email address, and profile picture with Google.{' '}
                      <span className="cursor-pointer text-[#8ab4f8] hover:underline">Privacy Policy</span> and{' '}
                      <span className="cursor-pointer text-[#8ab4f8] hover:underline">Terms of Service</span> apply.
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 px-6 pb-5 pt-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => setStep({ kind: 'choose' })}
                      className="h-10 cursor-pointer rounded-full px-5 text-[14px] font-medium text-[#8ab4f8] hover:bg-[#8ab4f8]/10 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => onSubmit(step.acc)}
                      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[#8ab4f8] px-6 text-[14px] font-medium text-[#062e6f] hover:bg-[#a3c5f7] disabled:opacity-70"
                    >
                      {loading && (
                        <span
                          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#062e6f]/30 border-t-[#062e6f]"
                          aria-hidden="true"
                        />
                      )}
                      Continue
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
    </motion.div>
  )
}
