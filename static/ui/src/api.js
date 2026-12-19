import { invoke, router } from '@forge/bridge';

/** Calls the app and turns a refusal into an Error with a message meant for the reader. */
export async function call(name, payload) {
  const answer = await invoke(name, payload);
  if (!answer.ok) throw new Error(answer.message);
  return answer.data;
}
export const openIssue = (key) => router.open(`/browse/${key}`);
