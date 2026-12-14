"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function DeleteRoute({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function remove() {
    if (!window.confirm(`Delete "${name}"? Its shared link will stop working.`)) return;
    const { error } = await createClient().from("routes").delete().eq("id", id);
    if (error) setFailed(true);
    else router.refresh();
  }

  return (
    <button type="button" className="linkbutton" onClick={remove}>
      {failed ? "Delete failed, try again" : "Delete"}
    </button>
  );
}
