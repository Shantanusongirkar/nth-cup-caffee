'use client';

import { useEffect, useState } from "react";
import { toast } from "sonner";

type Staff = { id: string; name: string; email: string; createdAt: string };
export default function StaffManagement() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [busy, setBusy] = useState(false);
  async function load() {
    const response = await fetch('/api/admin/staff');
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Unable to load staff.');
    setStaff(data.staff);
  }
  useEffect(() => {
    fetch('/api/admin/staff')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Unable to load staff.');
        return data.staff as Staff[];
      })
      .then(setStaff)
      .catch((error) => toast.error(error.message));
  }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch('/api/admin/staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: form.get('name'), email: form.get('email'), password: form.get('password') }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to create staff account.');
      formElement.reset(); await load(); toast.success('Staff account created.');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Unable to create staff account.'); }
    finally { setBusy(false); }
  }
  return <section className="max-w-2xl space-y-6 p-4"><h1 className="text-2xl font-bold">Staff Management</h1><form onSubmit={submit} className="space-y-3 rounded-xl border p-4"><input name="name" required minLength={2} maxLength={120} placeholder="Name" className="w-full rounded border p-2"/><input name="email" type="email" required placeholder="Email" className="w-full rounded border p-2"/><input name="password" type="password" required minLength={12} maxLength={128} placeholder="Temporary password (12+ characters)" className="w-full rounded border p-2"/><button disabled={busy} className="rounded bg-primary px-4 py-2 text-primary-foreground">{busy ? 'Creating…' : 'Create staff account'}</button></form><div className="space-y-2">{staff.map((person) => <div key={person.id} className="rounded-lg border p-3"><strong>{person.name}</strong><p className="text-sm text-muted-foreground">{person.email}</p></div>)}</div></section>;
}
