import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { can } from '@/lib/permissions'
import { getDeleteRules, saveDeleteRule } from '@/lib/deleteRules'

// Regole di cancellazione (cosa succede ai figli eliminando il padre).
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'deleterules', 'read')) return NextResponse.json({ error: 'Il tuo profilo non può vedere le regole di cancellazione' }, { status: 403 })
  return NextResponse.json({ rules: await getDeleteRules() })
}

// { key, value }
export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'deleterules', 'update')) return NextResponse.json({ error: 'Il tuo profilo non può cambiare le regole di cancellazione' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const err = await saveDeleteRule(String(body.key || ''), String(body.value || ''))
  if (err) return NextResponse.json({ error: err }, { status: 400 })
  return NextResponse.json({ ok: true })
}
