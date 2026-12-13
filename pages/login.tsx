import { FormEvent,useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";

export default function Login(){
  const router=useRouter();
  const [status,setStatus]=useState("");
  const [recoveryPassword,setRecoveryPassword]=useState("");
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const d=new FormData(e.currentTarget);
    const r=await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:d.get("email"),password:d.get("password")})}).catch(()=>null);
    if(r?.ok){
      const x=await r.json();
      setStatus("Login successful.");
      window.location.href=["admin","property_manager"].includes(x.role)?"/admin/dashboard":"/seller/dashboard";
    }else setStatus("Invalid email or password.");
  }
  async function requestReset(e:FormEvent<HTMLFormElement>){e.preventDefault();const email=String(new FormData(e.currentTarget).get("reset_email")||"");const r=await fetch("/api/auth/password-reset",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email})});const x=await r.json();setStatus(r.ok?"If the account exists, a password reset email has been sent.":x.detail||"Unable to send a reset email.");}
  async function updatePassword(e:FormEvent<HTMLFormElement>){e.preventDefault();const token=new URLSearchParams(window.location.hash.slice(1)).get("access_token");if(!token){setStatus("Open the reset link from your email to set a new password.");return}const r=await fetch("/api/auth/password-update",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({access_token:token,password:recoveryPassword})});const x=await r.json();setStatus(r.ok?"Password updated. You can now sign in.":x.detail||"Unable to update password.");}
  return <><section className="page-hero"><h1>Login</h1></section>{router.query.recovery==="1"?<form className="form-panel" onSubmit={updatePassword}><div className="form-grid"><label className="full">New Password<input type="password" minLength={8} value={recoveryPassword} onChange={e=>setRecoveryPassword(e.target.value)} required /></label><button className="button button-gold full">Set New Password</button>{status&&<p className="full" role="status">{status}</p>}</div></form>:<><form className="form-panel" onSubmit={submit}><div className="form-grid"><label className="full">Email<input name="email" type="email" required /></label><label className="full">Password<input name="password" type="password" required /></label><button className="button button-gold full">Login Securely</button>{status&&<p className="full" role="status">{status}</p>}</div></form><form className="form-panel" onSubmit={requestReset}><div className="form-grid"><label className="full">Forgot password? Enter your email<input name="reset_email" type="email" required /></label><button type="submit" className="button admin-secondary-button full">Send Password Reset Email</button></div></form><p className="section"><Link href="/signup">Create a seller account</Link></p></>}</>;
}
