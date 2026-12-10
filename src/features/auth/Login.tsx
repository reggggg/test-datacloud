import { ArrowRight, Cloud } from 'lucide-react'
import { Brand } from '../../components/ui'
import { Button } from '../../components/ui/button'

export function Login({
  error,
  onSignIn,
  pending,
  canSignIn,
  onDemo,
}: {
  error: string
  onSignIn: () => void
  pending: boolean
  canSignIn: boolean
  onDemo?: () => void
}) {
  return (
    <main className="relative grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_48%_40%,#f9e8db_0,#f7f6f1_66%)] p-6">
      <div className="absolute top-7 left-[max(22px,calc((100vw-1280px)/2))]">
        <Brand />
      </div>
      <section className="grid w-full max-w-[470px] justify-items-center gap-4 rounded-xl border border-[#e8e4da] bg-[#fffefa] px-9 pt-10 pb-[34px] text-center shadow-sm">
        <span className="grid size-[54px] place-items-center rounded-[15px] bg-[#fae9dd] text-[#c54d27]">
          <Cloud size={28} />
        </span>
        <h1 className="text-[clamp(26px,5vw,34px)]">Welcome to CloudLedger</h1>
        <p className="text-sm text-[#65655c]">
          Sign in to view your cloud resources and monthly costs.
        </p>
        {error && (
          <p className="w-full p-2.5 text-sm break-words text-[#873e28]" role="alert">
            {error}
          </p>
        )}
        <Button
          variant="outline"
          className="mt-2 min-h-[45px] w-full justify-between"
          onClick={onSignIn}
          disabled={!canSignIn}
          loading={pending}
        >
          {!pending && (
            <strong className="text-lg text-[#3468c3]" aria-hidden="true">
              G
            </strong>
          )}
          {pending ? 'Connecting to Google…' : 'Continue with Google'}
          <ArrowRight size={16} />
        </Button>
        {!canSignIn && (
          <p className="text-xs leading-relaxed text-[#65655c] [&_code]:font-sans [&_code]:font-semibold [&_code]:break-words">
            Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in{' '}
            <code>.env.local</code>, then restart Vite to enable Google sign-in.
          </p>
        )}
        {onDemo && (
          <Button variant="ghost" onClick={onDemo}>
            Explore demo <ArrowRight size={15} />
          </Button>
        )}
      </section>
    </main>
  )
}
