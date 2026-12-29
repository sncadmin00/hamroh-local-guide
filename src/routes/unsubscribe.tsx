import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useI18n } from '@/lib/i18n'

export const Route = createFileRoute('/unsubscribe')({
  component: UnsubscribePage,
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === 'string' ? search.token : '',
  }),
})

const T = {
  ru: {
    title: 'Отписка от писем', loading: 'Проверяем ссылку…', ready: 'Больше не присылать вам письма?', confirm: 'Отписаться', submitting: 'Отписываем…',
    success: 'Вы отписались от писем.', already: 'Вы уже отписаны.', invalid: 'Ссылка недействительна или устарела.', error: 'Не получилось. Попробуйте позже.',
  },
  uz: {
    title: 'Xatlardan voz keçiş', loading: 'Havola tekşirilmoqda…', ready: 'Sizga boşqa xat yubormaylikmi?', confirm: 'Voz keçiş', submitting: 'Bajarilmoqda…',
    success: 'Endi sizga xat yubormaymiz.', already: 'Siz allaqaçon voz keçgansiz.', invalid: 'Havola yaroqsiz yoki eskirgan.', error: 'Bölmadi. Keyinroq urinib köring.',
  },
  en: {
    title: 'Unsubscribe', loading: 'Checking your link…', ready: 'Stop receiving emails from us?', confirm: 'Unsubscribe', submitting: 'Processing…',
    success: 'You have been unsubscribed.', already: 'You are already unsubscribed.', invalid: 'This link is invalid or expired.', error: 'Something went wrong. Please try again later.',
  },
}

function UnsubscribePage() {
  const { lang } = useI18n()
  const t = T[lang]
  const { token } = Route.useSearch()
  const [state, setState] = useState<
    'loading' | 'ready' | 'already' | 'invalid' | 'submitting' | 'success' | 'error'
  >('loading')

  useEffect(() => {
    if (!token) {
      setState('invalid')
      return
    }
    fetch(`/email/unsubscribe?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.valid) setState('ready')
        else if (data.reason === 'already_unsubscribed') setState('already')
        else setState('invalid')
      })
      .catch(() => setState('error'))
  }, [token])

  const confirm = async () => {
    setState('submitting')
    try {
      const res = await fetch('/email/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = await res.json()
      if (data.success) setState('success')
      else if (data.reason === 'already_unsubscribed') setState('already')
      else setState('error')
    } catch {
      setState('error')
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-background">
      <div className="max-w-md w-full text-center space-y-4 border border-border rounded-3xl p-8 bg-card">
        <h1 className="font-display text-3xl">{t.title}</h1>
        {state === 'loading' && <p className="text-muted-foreground">{t.loading}</p>}
        {state === 'ready' && (
          <>
            <p className="text-muted-foreground">
              {t.ready}
            </p>
            <button
              onClick={confirm}
              className="bg-primary text-primary-foreground min-h-12 px-7 rounded-full font-medium hover:opacity-90"
            >
              {t.confirm}
            </button>
          </>
        )}
        {state === 'submitting' && <p className="text-muted-foreground">{t.submitting}</p>}
        {state === 'success' && (
          <p className="text-foreground">{t.success}</p>
        )}
        {state === 'already' && (
          <p className="text-foreground">{t.already}</p>
        )}
        {state === 'invalid' && (
          <p className="text-destructive">{t.invalid}</p>
        )}
        {state === 'error' && (
          <p className="text-destructive">{t.error}</p>
        )}
      </div>
    </div>
  )
}
