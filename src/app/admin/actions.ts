"use server";

import { revalidatePath } from "next/cache";
import { supabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Makes someone an admin or takes it away. The database enforces the same rules (row level
 * security): only admins, only for other people. The checks here give clear messages.
 */
export async function setRole(userId: string, role: "user" | "admin"): Promise<{ error?: string }> {
  if (!supabaseConfigured || !UUID.test(userId) || (role !== "user" && role !== "admin")) {
    return { error: "That change is not valid." };
  }
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "Sign in again." };
  if (auth.user.id === userId) return { error: "You cannot change your own role. Ask another admin." };

  const { data, error } = await supabase.from("profiles").update({ role }).eq("id", userId).select("id");
  if (error || !data?.length) return { error: "The role was not changed. Are you still an admin?" };
  revalidatePath("/admin");
  return {};
}
