import { redirect } from "next/navigation";
import { getCurrentDoctorSession } from "@/lib/auth";

export async function requireDoctorSession() {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    redirect("/login");
  }

  return session;
}
