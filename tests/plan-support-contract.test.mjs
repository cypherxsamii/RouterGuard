import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const plans=read('../src/PlanCenter.tsx');
const app=read('../src/App.tsx');
const support=read('../src/SupportRequestForm.tsx');
const contact=read('../src/ContactPage.tsx');
const report=read('../src/ReportPage.tsx');
const worker=read('../worker/src/index.ts');
const gmail=read('../worker/src/email/gmail.ts');
const migration=read('../worker/migrations/0006_support_requests.sql');

test('plan cards use cumulative Basic, Advanced and Pro entitlements',()=>{
 assert.ok(plans.includes("const rank=(plan:string)=>plan==='pro'?2:plan==='advanced'?1:0"));
 assert.ok(plans.includes("rank(currentPlan)>=rank(t.name.toLowerCase())"));
 assert.ok(app.includes("currentPlan==='pro'?2:currentPlan==='advanced'?1:0"));
 assert.ok(app.includes("planRank>=1"),'Advanced and Pro unlock Advanced feature page');
 assert.ok(app.includes("active==='Security'?<SecurityReviewPage"),'Security review workspace is available on every plan while advanced integrations remain gated');
 assert.ok(worker.includes("CASE k.plan WHEN 'pro' THEN 2 WHEN 'advanced' THEN 1 ELSE 0 END DESC"),'highest active tier wins when multiple keys are active');
});

test('contact and report forms submit subject and reason from verified account session',()=>{
 assert.ok(support.includes("body:JSON.stringify({kind,subject:subject.trim(),reason:reason.trim()})"));
 assert.ok(support.includes("credentials:'include'"));
 assert.ok(contact.includes("SupportRequestForm kind=\"contact\""));
 assert.ok(report.includes("SupportRequestForm kind=\"report\""));
 assert.ok(app.includes("['Report issue',AlertTriangle]"));
 assert.ok(worker.includes('const supportRequestRoute = url.pathname === "/api/support/requests"'));
 assert.ok(worker.includes('if (!account.emailVerified || !session.user.email)'));
 assert.ok(worker.includes('to: "cypherxsamii@gmail.com"'));
 assert.ok(worker.includes('replyTo: session.user.email'));
 assert.ok(gmail.includes('Reply-To:'));
 assert.ok(migration.includes('CREATE TABLE IF NOT EXISTS support_requests'));
 assert.ok(worker.includes("datetime('now','-1 minute')"),'support form must be rate-limited per account');
});

test('contact page exposes the requested clickable direct email and phone links',()=>{
 assert.ok(contact.includes('mailto:cypherxsamii@gmail.com'));
 assert.ok(contact.includes('tel:+923393817860'));
 assert.ok(contact.includes('cypherxsamii@gmail.com'));
 assert.ok(contact.includes('+92 339 3817860'));
});

test('contact page keeps contact form separate and links to the dedicated report form',()=>{
 assert.ok(contact.includes('onOpenReport'));
 assert.ok(contact.includes('className="contact-report-button"'));
 assert.ok(contact.includes('Report an issue'));
 assert.ok(app.includes("active==='Contact Us'?<ContactPage onOpenReport={()=>setActive('Report issue')}/>"));
 assert.ok(app.includes("active==='Report issue'?<ReportPage/>"));
});
