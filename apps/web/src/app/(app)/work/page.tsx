import { redirect } from 'next/navigation';

/** "My work" is now the start of the Chat tab; old links and notifications land there. */
export default function WorkPage() {
  redirect('/chat');
}
