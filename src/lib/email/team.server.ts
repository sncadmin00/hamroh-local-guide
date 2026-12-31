import { supabaseAdmin } from '@/integrations/supabase/client.server'
import { enqueueTransactionalEmail } from './enqueue.server'
import { emailGuide } from './notice.server'

const TEAM = 'hello@hamrohim.com'

/** A letter to the team with a link to the admin section. Never throws: the guest's action is already saved. */
export async function tellTeam({ key, title, lines, tab, replyTo }: { key: string; title: string; lines: (string | null | undefined)[]; tab: string; replyTo?: string }): Promise<boolean> {
  try {
    return await enqueueTransactionalEmail({
      supabase: supabaseAdmin,
      templateName: 'notice',
      recipientEmail: TEAM,
      templateData: { title, lines: lines.filter(Boolean), url: `https://hamrohim.com/admin?tab=${tab}`, locale: 'ru' },
      idempotencyKey: key,
      ...(replyTo && { replyTo }),
    })
  } catch (e) {
    console.error('team email failed', e)
    return false
  }
}

export async function tellTeamAboutTour(tourId: string, edited = false) {
  const { data } = await supabaseAdmin.from('tours').select('title, submitted_at, guides(name)').eq('id', tourId).maybeSingle()
  await tellTeam({
    key: `team-tour-${tourId}-${edited ? `edit-${Date.now()}` : data?.submitted_at}`,
    title: edited ? 'Гид изменил тур' : 'Новый тур на проверку',
    lines: [data?.title, (data?.guides as { name: string } | null)?.name],
    tab: 'moderation',
  })
}

/** Every new guide application, from the site and from the app: one letter each. */
export async function tellTeamAboutApplications() {
  try {
    const before = new Date(Date.now() - 60_000).toISOString()
    const { data, error } = await supabaseAdmin.from('guide_applications')
      .select('id, full_name, email, phone, telegram, city, languages, specialization, experience_years, about')
      .is('team_told_at', null).lte('created_at', before).order('created_at').limit(50)
    if (error) throw error
    for (const a of data ?? []) {
      // Marked first: a failed letter must not come back every minute.
      const { error: e } = await supabaseAdmin.from('guide_applications').update({ team_told_at: new Date().toISOString() }).eq('id', a.id)
      if (e) throw e
      await enqueueTransactionalEmail({
        supabase: supabaseAdmin,
        templateName: 'guide-application-admin',
        recipientEmail: TEAM,
        templateData: {
          fullName: a.full_name, email: a.email, phone: a.phone, telegram: a.telegram, city: a.city, languages: a.languages,
          specialization: a.specialization, experienceYears: a.experience_years, about: a.about, reviewUrl: 'https://hamrohim.com/admin?tab=applications',
        },
        idempotencyKey: `guide-app-${a.id}`,
      })
    }
  } catch (e) {
    console.error('application letters to the team failed', e)
  }
}

/** Unread questions to support: one letter per person, however many lines they wrote. */
export async function tellTeamAboutSupport() {
  try {
    const before = new Date(Date.now() - 60_000).toISOString()
    const { data, error } = await supabaseAdmin.from('support_messages').select('id, user_id, body')
      .eq('from_team', false).is('read_at', null).is('team_told_at', null).lte('created_at', before).order('created_at').limit(200)
    if (error) throw error
    for (const user of new Set((data ?? []).map((m) => m.user_id))) {
      const lines = data!.filter((m) => m.user_id === user), ids = lines.map((m) => m.id)
      const { data: p } = await supabaseAdmin.from('profiles').select('full_name').eq('id', user).maybeSingle()
      // Marked first: a failed letter must not come back every minute.
      const { error: e } = await supabaseAdmin.from('support_messages').update({ team_told_at: new Date().toISOString() }).in('id', ids)
      if (e) throw e
      await tellTeam({ key: `team-support-${ids[0]}`, title: 'Вопрос в поддержку', lines: [p?.full_name, ...lines.map((m) => m.body)], tab: 'support' })
    }
  } catch (e) {
    console.error('support letters to the team failed', e)
  }
}

const FROM_TEAM: Record<string, string> = { ru: 'Сообщение от Hamroh', uz: 'Hamroh jamoasidan xabar', en: 'A message from Hamroh' }

/** What the team wrote and the person has not read in a minute goes to their mail, one letter for all the lines. */
export async function tellPeopleAboutSupport() {
  try {
    const before = new Date(Date.now() - 60_000).toISOString()
    const { data, error } = await supabaseAdmin.from('support_messages').select('id, user_id, body')
      .eq('from_team', true).is('read_at', null).is('team_told_at', null).lte('created_at', before).order('created_at').limit(200)
    if (error) throw error
    for (const user of new Set((data ?? []).map((m) => m.user_id))) {
      const lines = data!.filter((m) => m.user_id === user), ids = lines.map((m) => m.id)
      const { data: p } = await supabaseAdmin.from('profiles').select('locale').eq('id', user).maybeSingle()
      // Marked first: a failed letter must not come back every minute.
      const { error: e } = await supabaseAdmin.from('support_messages').update({ team_told_at: new Date().toISOString() }).in('id', ids)
      if (e) throw e
      const locale = p?.locale?.slice(0, 2) ?? 'ru'
      await emailGuide(user, {
        key: `support-${ids[0]}`, title: FROM_TEAM[locale] ?? FROM_TEAM.ru!, locale, url: 'https://hamrohim.com/help?chat=1',
        lines: lines.flatMap((m) => m.body.split(/\n+/)),
      })
    }
  } catch (e) {
    console.error('letters about team messages failed', e)
  }
}

/** The passport photo is needed only for the decision: afterwards the file is deleted. */
export async function deletePassports() {
  try {
    const { data, error } = await supabaseAdmin.from('guide_applications').select('id, id_document_url').not('id_document_url', 'is', null).in('status', ['approved', 'rejected']).limit(20)
    if (error) throw error
    for (const a of data ?? []) {
      const path = decodeURIComponent(a.id_document_url!.replace(/^.*\/guide-application-photos\//, '').split('?')[0]!)
      const gone = await supabaseAdmin.storage.from('guide-application-photos').remove([path])
      if (gone.error) { console.error('passport not deleted', a.id, gone.error.message); continue }
      const { error: e } = await supabaseAdmin.from('guide_applications').update({ id_document_url: null }).eq('id', a.id)
      if (e) throw e
    }
  } catch (e) {
    console.error('passports not deleted', e)
  }
}

/** A guide accepted with a photo still in the private bucket has a picture nobody can open: copy it to the public one. */
export async function publishGuidePhotos() {
  try {
    const { data, error } = await supabaseAdmin.from('guides').select('id, photo_url').like('photo_url', 'applications/%').limit(10)
    if (error) throw error
    for (const g of data ?? []) {
      const path = g.photo_url!
      const file = await supabaseAdmin.storage.from('guide-application-photos').download(path)
      if (file.error || !file.data) { console.error('guide photo not found', g.id); continue }
      const target = `approved/${g.id}/${path.split('/').pop()}`
      const up = await supabaseAdmin.storage.from('guide-photos').upload(target, file.data, { upsert: true, contentType: file.data.type || undefined })
      if (up.error) { console.error('guide photo not copied', g.id, up.error.message); continue }
      const { error: e } = await supabaseAdmin.from('guides')
        .update({ photo_url: supabaseAdmin.storage.from('guide-photos').getPublicUrl(target).data.publicUrl }).eq('id', g.id).eq('photo_url', path)
      if (e) throw e
    }
  } catch (e) {
    console.error('guide photos not published', e)
  }
}
