import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import StaffManagement from "./staff-management";

export default async function StaffPage() {
  const session = await getServerSession(authOptions);
  if ((session?.user as { role?: string } | undefined)?.role !== "OWNER") redirect("/admin");
  return <StaffManagement />;
}
