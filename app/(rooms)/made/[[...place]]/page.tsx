import { redirect } from "next/navigation";

/** The lists of things made. The shell draws them and reads the address itself. One thing opens in its own chat. */
export default async function Page({ params }: PageProps<"/made/[[...place]]">) {
  const { place } = await params;
  if (place?.[1]) redirect(`/open/${place[1]}`);
  return null;
}
