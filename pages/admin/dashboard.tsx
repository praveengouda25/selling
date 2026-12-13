import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";

type DashboardStats = {
  total_users: number;
  total_properties: number;
  pending_properties: number;
  approved_properties: number;
  rejected_properties: number;
  total_enquiries: number;
  new_contact_messages: number;
};


export default function AdminDashboard() {
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/admin/dashboard")
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || "Unable to load dashboard.");
        setStats(result);
      })
      .catch((error: Error) => setStatus(error.message));
  }, []);

  const metrics: [string, keyof DashboardStats][] = [
    ["Pending Properties", "pending_properties"],
    ["Approved Properties", "approved_properties"],
    ["Rejected Properties", "rejected_properties"],
    ["Total Properties", "total_properties"],
    ["Registered Users", "total_users"],
    ["Buyer Enquiries", "total_enquiries"],
    ["New Contact Messages", "new_contact_messages"],
  ];

  return (
    <>
      <section className="page-hero">
        <p className="eyebrow">ADMIN DASHBOARD</p>
        <h1>Property Operations</h1>
      </section>
      <section className="section">
        {status && (
          <div className="admin-notice" role="status">
            {status}
            {status.startsWith("Sign in") && <Link href="/admin/login">Admin sign in</Link>}
          </div>
        )}
        {stats ? (
          <div className="admin-metrics">
            {metrics.map(([label, key]) => (
              <article className="admin-metric" key={key}>
                <span>{label}</span>
                <strong>{stats[key]}</strong>
              </article>
            ))}
          </div>
        ) : !status ? <p>Loading dashboard...</p> : null}
        <div className="admin-dashboard-actions">
          <Link className="button button-gold" href="/admin/properties">Review property submissions</Link>
          <Link className="button admin-secondary-button" href="/admin/enquiries">Manage enquiries</Link>
          <Link className="button admin-secondary-button" href="/admin/users">Manage users</Link>
          <Link className="button admin-secondary-button" href="/admin/catalog/categories">Categories</Link>
          <Link className="button admin-secondary-button" href="/admin/catalog/locations">Locations</Link>
          <Link className="button admin-secondary-button" href="/properties">View public listings</Link>
          <button className="button admin-secondary-button" type="button" onClick={async()=>{await fetch("/api/auth/logout",{method:"POST"});await router.push("/admin/login")}}>Log out</button>
        </div>
      </section>
    </>
  );
}
