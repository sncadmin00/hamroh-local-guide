import { createFileRoute } from '@tanstack/react-router';
import {
  buildBookingPdf,
  loadFullBooking,
  mailLinkEnded,
  verifyBookingPdfToken,
} from '@/lib/booking-pdf.server';
import { normalizePdfLocale } from '@/lib/booking-pdf-i18n';

const GONE = { ru: ['Ссылка больше не работает', 'Войти и открыть бронь'], uz: ['Havola endi işlamaydi', 'Kiriş va bronni oçiş'], en: ['This link no longer works', 'Log in and open the booking'] };
/** Shown in the browser to somebody who came from an old email or a copied link. */
function gone(request: Request, id: string, status: number) {
  const asked = new URL(request.url).searchParams.get('locale') ?? request.headers.get('accept-language') ?? '';
  const l = normalizePdfLocale(asked), [title, button] = GONE[l];
  const to = `/login?redirect=${encodeURIComponent(`/my-bookings?b=${encodeURIComponent(id)}`)}`;
  return new Response(
    `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:24px;padding:24px;box-sizing:border-box;text-align:center;font:18px/1.4 system-ui,sans-serif;color:#12233d}img{width:150px}h1{font-size:26px;font-weight:600;margin:0}a{display:inline-flex;align-items:center;min-height:52px;padding:0 28px;border-radius:99px;background:#0a7c80;color:#fff;font-weight:600;text-decoration:none}</style></head><body><img src="/hm/logo-t.svg" alt="Hamroh"><h1>${title}</h1><a href="${to}">${button}</a></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' } },
  );
}

export const Route = createFileRoute('/api/public/bookings/$id/pdf')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get('token');
        const bookingId = params.id;

        // Basic uuid check
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId)) {
          return new Response('Not found', { status: 404 });
        }
        const pass = verifyBookingPdfToken(bookingId, token);
        if (pass === 'bad') return gone(request, bookingId, 401);
        if (pass === 'expired') return gone(request, bookingId, 410);

        const full = await loadFullBooking(bookingId);
        if (!full) return gone(request, bookingId, 404);
        if (pass === 'mail' && mailLinkEnded(full.booking.date)) return gone(request, bookingId, 410);

        if (full.booking.status !== 'confirmed' && full.booking.status !== 'completed') {
          return gone(request, bookingId, 403);
        }

        const bytes = await buildBookingPdf(full, {
          origin: url.origin,
          locale: normalizePdfLocale(url.searchParams.get('locale') ?? full.booking.locale),
        });

        return new Response(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `inline; filename="hamroh-booking-${bookingId.slice(0, 8)}.pdf"`,
            'Cache-Control': 'private, no-store',
          },
        });
      },
    },
  },
});
