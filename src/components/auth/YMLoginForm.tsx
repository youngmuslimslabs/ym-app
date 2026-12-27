import GoogleSignInButton from '@/components/auth/GoogleSignInButton'

interface YMLoginFormProps {
  onSuccess: (destination: string) => void
  onError: (error: string) => void
  error: string | null
  /** A calm note above the button, such as "Your session ended". */
  notice?: string | null
}

/**
 * The sign-in block: one line of help, the Google button, and the legal line.
 * It takes its text colour from the parent, so it works on the dark phone
 * screen and on the light side of the desktop split.
 */
export function YMLoginForm({ onSuccess, onError, error, notice }: YMLoginFormProps) {
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-4">
      {error ? (
        // Snow box on both backgrounds, so the red line and the text keep their contrast.
        <p key="error" role="alert" className="doorway-rise-2 border-l-[3px] border-destructive bg-background px-4 py-3 font-semibold text-foreground">
          {error}
        </p>
      ) : (
        <p key="help" className="doorway-rise-2 opacity-80">
          {notice ? `${notice} ` : ''}Sign in with your youngmuslims.com Google account.
        </p>
      )}

      <div className="doorway-rise-3 w-full">
        <GoogleSignInButton onSuccess={onSuccess} onError={onError} />
      </div>

      <p className="doorway-rise-3 text-sm opacity-80">
        By continuing, you accept the{' '}
        <a href="/legal-lol" className="font-semibold underline underline-offset-4">
          Terms
        </a>{' '}
        and the{' '}
        <a href="/legal-lol" className="font-semibold underline underline-offset-4">
          Privacy Policy
        </a>
        .
      </p>
    </div>
  )
}
