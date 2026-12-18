import { page } from "@/app/session";
import { myProfile } from "@/server/people/profile";
import { Profile } from "./Profile";

export default async function ProfilePage() {
  return <Profile {...await page((session) => myProfile(session, {}))} />;
}
