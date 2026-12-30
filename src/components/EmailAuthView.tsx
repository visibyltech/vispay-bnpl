import React, { useState } from 'react';
import { Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { VisPayLogo } from './VisPayLogo.tsx';
import { signInWithEmail, createEmailAccount } from '../lib/firebase.ts';

export function EmailAuthView({ onBack, onSuccess, onToast }: { onBack:()=>void; onSuccess:()=>void; onToast:(tone:'success'|'error'|'info',title:string,detail?:string)=>void }) {
 const [mode,setMode]=useState<'login'|'signup'>('login');
 const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [showPassword,setShowPassword]=useState(false);
 const [businessName,setBusinessName]=useState(''); const [phone,setPhone]=useState(''); const [busy,setBusy]=useState(false);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);try{
  if(mode==='signup'){if(!businessName.trim()||!phone.trim())throw new Error('Enter your business name and phone number.');const c=await createEmailAccount(email.trim(),password);localStorage.setItem('vispay_signup_business',businessName.trim());localStorage.setItem('vispay_signup_phone',phone.trim());onToast('success','Account created','Check your email and verify your address, then continue to merchant onboarding.');}
  else await signInWithEmail(email.trim(),password);
  onSuccess();
 }catch(err){const code=(err as {code?:string}).code;let msg=err instanceof Error?err.message:'Authentication failed';if(code==='auth/invalid-credential'||code==='auth/wrong-password')msg='Email or password is incorrect.';if(code==='auth/email-already-in-use')msg='This email already has an account. Sign in instead.';if(code==='auth/weak-password')msg='Password must be at least 6 characters.';if(code==='auth/invalid-email')msg='Enter a valid email address.';onToast('error',mode==='login'?'Sign-in failed':'Account creation failed',msg);}finally{setBusy(false);}};
 return <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4"><div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 sm:p-8 shadow-sm">
 <button onClick={onBack} className="mb-5 flex items-center gap-2 text-sm text-slate-500"><ArrowLeft className="h-4 w-4"/> Back</button><VisPayLogo variant="full" className="mx-auto mb-5 w-36"/>
 <h1 className="text-2xl font-bold text-slate-900">{mode==='login'?'Sign in to VisPay':'Create your merchant account'}</h1><p className="mt-1 text-sm text-slate-500">{mode==='login'?'Access your merchant workspace and API credentials.':'Start with your business details and email login.'}</p>
 <form onSubmit={submit} className="mt-6 space-y-4">
 {mode==='signup'&&<><div><label className="mb-1 block text-sm font-medium">Business name</label><input required value={businessName} onChange={e=>setBusinessName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3.5 py-3 text-sm" placeholder="Registered or trading name"/></div><div><label className="mb-1 block text-sm font-medium">Business phone number</label><input required type="tel" value={phone} onChange={e=>setPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3.5 py-3 text-sm" placeholder="+234..."/></div></>}
 <div><label className="mb-1 block text-sm font-medium">Email address</label><input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3.5 py-3 text-sm" placeholder="you@business.com"/></div>
 <div><label className="mb-1 block text-sm font-medium">Password</label><div className="relative"><input required minLength={6} type={showPassword?'text':'password'} autoComplete={mode==='login'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3.5 py-3 pr-12 text-sm" placeholder="At least 6 characters"/><button type="button" onClick={()=>setShowPassword(v=>!v)} className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500" aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff className="h-5 w-5"/>:<Eye className="h-5 w-5"/>}</button></div></div>
 <button disabled={busy} className="w-full rounded-xl bg-[#123c9a] py-3.5 text-sm font-semibold text-white disabled:opacity-60">{busy?(mode==='login'?'Signing in…':'Creating account…'):(mode==='login'?'Sign in':'Create account')}</button></form>
 <p className="mt-5 text-center text-sm text-slate-600">{mode==='login'?"Don't have a merchant account?":"Already registered?"} <button onClick={()=>setMode(mode==='login'?'signup':'login')} className="font-semibold text-[#123c9a]">{mode==='login'?'Create account':'Sign in'}</button></p>
 </div></div>;
}