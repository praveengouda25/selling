import { FormEvent,useState } from "react";
import { useRouter } from "next/router";
export default function Signup(){
 const router=useRouter();
 const [status,setStatus]=useState("");
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const d=new FormData(e.currentTarget);const r=await fetch("/api/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({full_name:d.get("full_name"),phone:d.get("phone"),email:d.get("email"),password:d.get("password")})}).catch(()=>null);if(r?.ok){const x=await r.json();if(x.requires_email_confirmation){setStatus("Account created. Check your email to confirm it, then sign in.");return;}setStatus("Account created successfully.");await router.push("/seller/dashboard");}else{const x=await r?.json().catch(()=>null);setStatus(x?.detail||"Unable to create account.");}}
 return <><section className="page-hero"><h1>Create Your Account</h1></section><form className="form-panel" onSubmit={submit}><div className="form-grid"><label>Full Name<input name="full_name" required /></label><label>Mobile<input name="phone" type="tel" required /></label><label className="full">Email<input name="email" type="email" required /></label><label className="full">Password<input name="password" type="password" minLength={8} required /></label><button className="button button-gold full">Create Account</button>{status&&<p className="full">{status}</p>}</div></form></>;
}
