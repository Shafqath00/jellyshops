"use client";
import { LoadingMascot } from "@/features/mascot/mascot-loader";
import { useEffect, useState } from "react";
import { AdminPage, Banner, Button, Card, Field, SkeletonBlock, useToast } from "@/components/admin";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";
import { OwnerAlertSettings } from "@/features/order-alerts/owner-alert-settings";
type Wording = { subject:string; heading:string; message:string; closing:string };
const EMAIL_TYPES:Array<[string,string]>=[["PLACED","Order confirmed (after payment)"],["PAYMENT_CONFIRMED","Later payment confirmed"],["PROCESSING","Being prepared"],["PACKED","Packed"],["SHIPPED","Shipped"],["OUT_FOR_DELIVERY","Out for delivery"],["DELIVERED","Delivered"],["SHIPMENT_DELAYED","Delivery delayed"],["DELIVERY_FAILED","Delivery failed"],["CANCELLED","Order cancelled"],["REFUND_PROCESSED","Refund processed"],["DIGITAL_READY","Download ready"]];
export default function NotificationSettingsPage() {
 const { session, activeStore } = useAuth(); const token = session?.access_token; const storeId = activeStore?.id;
 const [brandName,setBrandName]=useState(""); const [replyTo,setReplyTo]=useState(""); const [accentColor,setAccentColor]=useState("#192642"); const [logoUrl,setLogoUrl]=useState(""); const [type,setType]=useState("PLACED"); const [preview,setPreview]=useState(""); const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false);
 const toast=useToast();
 const [loaded,setLoaded]=useState<{storeId:string;type:string;wording:Wording}|null>(null);
 const wording=loaded&&loaded.storeId===storeId&&loaded.type===type?loaded.wording:null;
 const endpoint=`${authApiOrigin()}/api/stores/${storeId}/order-notifications`;
 useEffect(()=>{if(!token||!storeId)return;let active=true;void fetch(`${endpoint}/branding`,{headers:{Authorization:`Bearer ${token}`}}).then(async r=>{if(!r.ok)throw new Error("Could not load email branding.");return r.json();}).then(b=>{if(active){setBrandName(b.brandName??"");setReplyTo(b.replyTo??"");setAccentColor(b.accentColor??"#192642");setLogoUrl(b.logoUrl??"");}}).catch((e:Error)=>{if(active)setMessage(e.message);});return()=>{active=false;};},[endpoint,storeId,token]);
 useEffect(()=>{if(!token||!storeId)return;let active=true;void fetch(`${endpoint}/templates/${type}`,{headers:{Authorization:`Bearer ${token}`}}).then(async r=>{if(!r.ok)throw new Error("Could not load email wording.");return r.json() as Promise<Wording>;}).then(value=>{if(active)setLoaded({storeId,type,wording:value});}).catch((e:Error)=>{if(active)setMessage(e.message);});return()=>{active=false;};},[endpoint,storeId,token,type]);
 const change=(field:keyof Wording,value:string)=>{if(wording&&storeId)setLoaded({storeId,type,wording:{...wording,[field]:value}});};
 async function submit(previewOnly:boolean){setBusy(true);setMessage("");try{if(previewOnly){if(!wording)return;const response=await fetch(`${endpoint}/preview`,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({type,template:wording})});if(!response.ok)throw new Error("Could not make the preview. Try again.");const result=await response.json();setPreview(result.html);}else{const save=await fetch(`${endpoint}/branding`,{method:"PUT",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({brandName:brandName||undefined,replyTo:replyTo||undefined,accentColor,logoUrl:logoUrl||undefined})});if(!save.ok)throw new Error("Could not save the branding. Check the reply address, and that the logo address starts with https://.");toast("Email branding saved");}}catch(e){setMessage(e instanceof Error?e.message:"Could not update email branding.");}finally{setBusy(false);}}
 async function saveWording(){if(!wording||!token||!storeId)return;setBusy(true);setMessage("");try{const response=await fetch(`${endpoint}/templates/${type}`,{method:"PUT",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(wording)});if(!response.ok)throw new Error("Could not save the email wording. Try again.");toast("Email wording saved");}catch(e){setMessage(e instanceof Error?e.message:"Could not save email wording.");}finally{setBusy(false);}}
 return <AdminPage title="Notifications" width="narrow" description="The emails customers get about their orders. Set your branding once, then change the wording of each email if you want to.">
  {message&&<Banner tone="critical" onDismiss={()=>setMessage("")}>{message}</Banner>}
  <OwnerAlertSettings/>
  <form className="jk-form" onSubmit={e=>{e.preventDefault();void submit(false);}}>
   <Card title="Branding" description="Shown at the top of every order email." actions={<Button type="submit" variant="primary" disabled={busy}>Save branding</Button>}>
    <div className="jk-stack-sm">
     <div className="jk-grid-2">
      <Field id="email-brand" label="Store name in emails" help="Leave empty to use your store name."><input id="email-brand" value={brandName} onChange={e=>setBrandName(e.target.value)} maxLength={100}/></Field>
      <Field id="email-reply" label="Replies go to" help="Customers who reply to an order email reach this address."><input id="email-reply" type="email" value={replyTo} onChange={e=>setReplyTo(e.target.value)}/></Field>
     </div>
     <Field id="email-logo" label="Logo web address" help="A link to your logo image, starting with https://. Leave empty to show your store name instead."><input id="email-logo" type="url" placeholder="https://" value={logoUrl} onChange={e=>setLogoUrl(e.target.value)}/></Field>
     <Field id="email-accent" label="Accent colour" help="The big colour block at the top of the email. Text and buttons adjust so they stay easy to read."><div className="jk-row"><input id="email-accent" type="color" className="jk-color-input" value={accentColor} onChange={e=>setAccentColor(e.target.value)}/><span className="jk-muted tabular-nums">{accentColor}</span></div></Field>
    </div>
   </Card>
  </form>
  <Card title="Email wording" description="Order details and the email layout are added automatically.">
   <div className="jk-stack-sm">
    <Field id="email-type" label="Email"><select id="email-type" aria-label="Email template" value={type} disabled={busy} onChange={e=>{setPreview("");setType(e.target.value);}}>{EMAIL_TYPES.map(([t,label])=><option key={t} value={t}>{label}</option>)}</select></Field>
    {wording?<>
     <Field id="email-subject" label="Subject"><input id="email-subject" value={wording.subject} maxLength={120} onChange={e=>change("subject",e.target.value)}/></Field>
     <Field id="email-heading" label="Heading"><input id="email-heading" value={wording.heading} maxLength={120} onChange={e=>change("heading",e.target.value)}/></Field>
     <Field id="email-message" label="Message"><textarea id="email-message" value={wording.message} maxLength={2000} rows={4} onChange={e=>change("message",e.target.value)}/></Field>
     <Field id="email-closing" label="Closing"><textarea id="email-closing" value={wording.closing} maxLength={1000} rows={2} onChange={e=>change("closing",e.target.value)}/></Field>
     <div className="jk-row"><Button variant="primary" disabled={busy} onClick={()=>void saveWording()}>Save wording</Button><Button disabled={busy} onClick={()=>void submit(true)}>Preview email</Button></div>
    </>:<div className="jk-stack-sm jelly-loading" role="status" aria-label="Loading email wording"><LoadingMascot label="Loading email wording" size="small" /><SkeletonBlock width="30%" height={14}/><SkeletonBlock height={34}/><SkeletonBlock height={34}/></div>}
   </div>
  </Card>
  {preview&&<Card title="Preview" description="Sample order details. Nothing is sent."><iframe title="Order email preview" sandbox="" srcDoc={preview} className="jk-email-preview"/></Card>}
 </AdminPage>;
}
