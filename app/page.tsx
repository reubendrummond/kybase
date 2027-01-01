import { cookies } from 'next/headers';
import KybaseApp from '@/components/KybaseApp';
import LoginForm from '@/components/LoginForm';
import { NOTE_QUERY_PARAM } from '@/lib/note-url';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/session';

export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const secret = process.env.KYBASE_SECRET;
  const sessionCookie = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const authenticated = !!secret && !!sessionCookie && await verifySessionToken(sessionCookie, secret);

  if (!authenticated) return <LoginForm />;

  const note = (await searchParams)[NOTE_QUERY_PARAM];
  const initialNoteId = typeof note === 'string' && note ? note.toLowerCase() : undefined;
  return <KybaseApp key={initialNoteId} initialNoteId={initialNoteId} />;
}
