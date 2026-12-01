import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { can } from '@/lib/permissions'
import { getValueListSettings, saveValueListSettings } from '@/lib/valueLists'
import { LANGUAGE_CATALOG, normalizeListKey } from '@/lib/valueListsShared'

// Elenco delle liste valori (serve all'amministrazione) e delle lingue attive.
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'valuelists', 'read')) return NextResponse.json({ error: 'Il tuo profilo non può vedere le liste valori' }, { status: 403 })
  const rows = await prisma.valueList.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { items: true } } } })
  return NextResponse.json({
    lists: rows.map((r) => ({ id: r.id, key: r.key, name: r.name, description: r.description, isSystem: r.isSystem, itemCount: r._count.items })),
    settings: await getValueListSettings(),
    catalog: LANGUAGE_CATALOG
  })
}

// Nuova lista { key?, name, description? }
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'valuelists', 'create')) return NextResponse.json({ error: 'Il tuo profilo non può creare liste valori' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : ''
  if (!name) return NextResponse.json({ error: 'Dai un nome alla lista' }, { status: 400 })
  const key = normalizeListKey(body.key || name)
  if (!key) return NextResponse.json({ error: 'Nome tecnico non valido' }, { status: 400 })
  if (await prisma.valueList.findUnique({ where: { key } })) return NextResponse.json({ error: 'Esiste già una lista con questo nome tecnico' }, { status: 409 })
  const description = typeof body.description === 'string' && body.description.trim() ? body.description.trim().slice(0, 200) : null
  const created = await prisma.valueList.create({ data: { key, name, description } })
  return NextResponse.json({ id: created.id, key: created.key }, { status: 201 })
}

// Lingue attive { languages: ['it','en'], defaultLang }
export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'valuelists', 'update')) return NextResponse.json({ error: 'Il tuo profilo non può modificare le liste valori' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const known = new Set(LANGUAGE_CATALOG.map((l) => l.code))
  const languages: string[] = Array.isArray(body.languages) ? Array.from(new Set(body.languages.filter((c: unknown) => typeof c === 'string' && known.has(c as string)))) as string[] : []
  if (languages.length === 0) return NextResponse.json({ error: 'Serve almeno una lingua' }, { status: 400 })
  const defaultLang = languages.includes(body.defaultLang) ? body.defaultLang : languages[0]
  await saveValueListSettings({ languages, defaultLang })
  return NextResponse.json({ ok: true })
}
