import { FormEvent, useState } from "react";
import { useRouter } from "next/router";

export default function AdminLogin() {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setStatus("");
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setStatus(result.detail || "Unable to sign in.");
        return;
      }
      if (!["admin", "property_manager"].includes(result.role)) {
        await fetch("/api/auth/logout", { method: "POST" });
        setStatus("This account does not have administrator access.");
        return;
      }
      await router.push("/admin/properties");
    } catch {
      setStatus("Unable to reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <section className="page-hero">
        <p className="eyebrow">V9 ADMINISTRATION</p>
        <h1>Administrator Login</h1>
      </section>
      <form className="form-panel" onSubmit={submit}>
        <div className="form-grid">
          <label className="full">Admin Email<input name="email" type="email" autoComplete="username" required /></label>
          <label className="full">Password<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="button button-gold full" type="submit" disabled={submitting}>
            {submitting ? "Signing in..." : "Secure Login"}
          </button>
          {status && <p className="full" role="status">{status}</p>}
        </div>
      </form>
    </>
  );
}
