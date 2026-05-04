import { redirect } from "next/navigation";
import { getCurrentDoctorSession } from "@/lib/auth";

export default async function HomePage() {
  const session = await getCurrentDoctorSession();
  redirect(session?.user?.id ? "/dashboard" : "/login");
}
