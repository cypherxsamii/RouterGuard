import {Clock3,KeyRound,LockKeyhole,ShieldCheck,Undo2} from 'lucide-react';
const plannedFields=['Plan: Basic / Advanced / Pro','Validity: hours, days, months or custom end date','Activation limit: single-use or a defined number of accounts','Status: active, expired, deactivated or revoked'];
export default function AdminPanel(){
 return <section className="admin-console">
  <div className="defaults-heading"><div><span className="eyebrow">OWNER ADMINISTRATION</span><h2>Activation key management</h2><p>Issue time-limited plan access and revoke it when required.</p></div><span className="admin-preview"><LockKeyhole size={14}/> Backend required</span></div>
  <div className="defaults-warning"><ShieldCheck size={16}/><span>This is an admin-console preview only. No activation keys can be generated, activated or revoked until secure admin login, server-side authorization and database storage are connected. Do not use browser-generated keys for subscriptions.</span></div>
  <div className="defaults-group"><h3><KeyRound size={15}/> Create an activation key</h3>
   <div className="admin-fields"><label>Plan<select disabled defaultValue="Advanced"><option>Basic</option><option>Advanced</option><option>Pro</option></select></label><label>Validity<select disabled defaultValue="30 days"><option>24 hours</option><option>7 days</option><option>30 days</option><option>90 days</option><option>Custom expiry</option></select></label><label>Allowed activations<select disabled defaultValue="1 account"><option>1 account</option><option>5 accounts</option><option>10 accounts</option></select></label></div>
   <button className="save-defaults" disabled><KeyRound size={15}/> Generate secure key (backend pending)</button>
  </div>
  <div className="defaults-group"><div className="admin-list-heading"><h3>Issued activation keys</h3><span>0 keys issued</span></div><div className="admin-empty"><KeyRound size={22}/><b>No activation keys yet</b><p>After backend integration, generated keys will appear here with plan, activation date, expiry, usage count and status.</p></div></div>
  <div className="defaults-group"><h3><Clock3 size={15}/> Key lifecycle and audit requirements</h3><ul className="admin-requirements">{plannedFields.map(x=><li key={x}>{x}</li>)}<li>Admin-only activate, deactivate and revoke actions with reason and audit timestamp</li><li>Expired or revoked keys must fail server-side checks immediately</li><li>Store only a cryptographic hash of each key; show the raw key once at creation</li><li>Bind entitlements to the account and re-check expiry on every privileged API request</li></ul></div>
 </section>
}
