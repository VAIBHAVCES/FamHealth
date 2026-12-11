import { AppShell } from "@/components/AppShell";
import { ProfilePage } from "@/components/ProfileCard";

export default function Profile() {
  return (
    <AppShell needsFamily={false}>
      <ProfilePage />
    </AppShell>
  );
}
