import { checkRole } from '@/amerta/access/checkRole'
import { getServerSideURL } from '@/amerta/utilities/getURL'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'

export async function GET(
  req: NextRequest,
): Promise<Response> {
  const token = req.cookies.get('payload-token')?.value
  const { searchParams } = new URL(req.url)
  const url = searchParams.get('url')

  // Only a page of this site: the preview link must not send whoever opens it on to another site
  let target: URL | null = null
  try {
    target = url ? new URL(url, getServerSideURL()) : null
  } catch {
    target = null
  }
  if (!target || target.origin !== new URL(getServerSideURL()).origin) {
    return new Response('No URL provided', { status: 404 })
  }

  if (!token) {
    return new Response('You are not allowed to preview this page', { status: 403 })
  }

  // validate the Payload token
  const userReq = await fetch(`${getServerSideURL()}/api/users/me`, {
    headers: {
      Authorization: `JWT ${token}`,
    },
  })

  const userRes = await userReq.json()

  if (!userReq.ok || !userRes?.user || !checkRole(['admin'], userRes.user)) {
    return new Response('You are not allowed to preview this page', { status: 403 })
  }

  redirect(target.toString())
}
