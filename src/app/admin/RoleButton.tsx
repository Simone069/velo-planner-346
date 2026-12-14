"use client";

import { useState, useTransition } from "react";
import { setRole } from "./actions";

export default function RoleButton({ id, email, admin }: { id: string; email: string; admin: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function change() {
    const next = admin ? "user" : "admin";
    const question = admin
      ? `Take admin rights away from ${email}?`
      : `Make ${email} an admin? Admins can see everyone who signed in and make others admins.`;
    if (!window.confirm(question)) return;
    setError("");
    start(async () => {
      const result = await setRole(id, next);
      if (result.error) setError(result.error);
    });
  }

  return (
    <div className="role-action">
      <button type="button" className="button secondary" onClick={change} disabled={pending}>
        {pending ? "One moment" : admin ? "Remove admin" : "Make admin"}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
