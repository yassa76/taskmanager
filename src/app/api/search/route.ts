import { NextRequest, NextResponse } from 'next/server'
import { labelOfItem } from '@/lib/valueLists'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getVisibility, taskWhere as visTaskWhere, subtaskWhere as visSubtaskWhere, clientWhere as visClientWhere, contactWhere as visContactWhere, type Visibility } from '@/lib/visibility'

interface SearchResultItem {
  id: string
  title: string
  subtitle?: string
}

interface SearchableEntity {
  type: string
  label: string
  href: (id: string) => string
  search: (q: string, vis: Visibility) => Promise<SearchResultItem[]>
}

// Registro delle entità cercabili: per aggiungerne una nuova in futuro basta
// aggiungere una voce qui, senza toccare il resto della route né il
// componente della barra di ricerca.
const ENTITIES: SearchableEntity[] = [
  {
    type: 'task',
    label: 'Task',
    href: (id) => `/tasks/${id}`,
    search: async (q, vis) => {
      const rows = await prisma.task.findMany({
        where: { title: { contains: q, mode: 'insensitive' }, AND: [visTaskWhere(vis)] },
        select: { id: true, title: true, client: { select: { name: true } } },
        take: 6
      })
      return rows.map((r) => ({ id: r.id, title: r.title, subtitle: r.client?.name ?? undefined }))
    }
  },
  {
    type: 'subtask',
    label: 'Sub-task',
    href: (id) => `/subtasks/${id}`,
    search: async (q, vis) => {
      const rows = await prisma.subtask.findMany({
        where: { title: { contains: q, mode: 'insensitive' }, AND: [visSubtaskWhere(vis)] },
        select: { id: true, title: true, task: { select: { title: true } } },
        take: 6
      })
      return rows.map((r) => ({ id: r.id, title: r.title, subtitle: r.task?.title }))
    }
  },
  {
    type: 'client',
    label: 'Clienti',
    href: (id) => `/clients/${id}`,
    search: async (q, vis) => {
      const rows = await prisma.client.findMany({
        where: { name: { contains: q, mode: 'insensitive' }, AND: [visClientWhere(vis)] },
        select: { id: true, name: true, industryItem: { select: { code: true, labels: true } } },
        take: 6
      })
      return rows.map((r) => ({ id: r.id, title: r.name, subtitle: labelOfItem(r.industryItem) ?? undefined }))
    }
  },
  {
    type: 'contact',
    label: 'Contatti',
    href: (id) => `/contacts/${id}`,
    search: async (q, vis) => {
      // nome, cognome, "nome cognome", email, telefono, codice fiscale (senza spazi e maiuscole), citta'
      const words = q.split(/\s+/).filter(Boolean)
      const rows = await prisma.contact.findMany({
        where: {
          AND: [
            visContactWhere(vis),
            {
              OR: [
                { AND: words.map((w) => ({ OR: [{ firstName: { contains: w, mode: 'insensitive' as const } }, { lastName: { contains: w, mode: 'insensitive' as const } }] })) },
                { email: { contains: q, mode: 'insensitive' } },
                { phone: { contains: q } },
                { taxCode: { contains: q.replace(/\s+/g, ''), mode: 'insensitive' } },
                { city: { contains: q, mode: 'insensitive' } },
                { notes: { contains: q, mode: 'insensitive' } }
              ]
            }
          ]
        },
        select: { id: true, firstName: true, lastName: true, client: { select: { name: true } }, role: { select: { code: true, labels: true } } },
        take: 6
      })
      return rows.map((r) => ({
        id: r.id,
        title: `${r.firstName} ${r.lastName}`,
        subtitle: [labelOfItem(r.role), r.client?.name].filter(Boolean).join(' · ')
      }))
    }
  },
  {
    type: 'person',
    label: 'Persone',
    href: (id) => `/owners/${id}`,
    search: async (q) => {
      const rows = await prisma.user.findMany({
        where: { name: { contains: q, mode: 'insensitive' } },
        select: { id: true, name: true, email: true },
        take: 6
      })
      return rows.map((r) => ({ id: r.id, title: r.name || r.email, subtitle: r.email }))
    }
  }
]

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const q = (searchParams.get('q') || '').trim()
  if (q.length < 3) return NextResponse.json({ groups: [] })

  const vis = await getVisibility(session)
  const groups = await Promise.all(
    ENTITIES.map(async (entity) => ({
      type: entity.type,
      label: entity.label,
      items: (await entity.search(q, vis)).map((item) => ({ ...item, href: entity.href(item.id) }))
    }))
  )

  return NextResponse.json({ groups: groups.filter((g) => g.items.length > 0) })
}
