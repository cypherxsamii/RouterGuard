import {Flag,Mail,Phone,ShieldCheck} from 'lucide-react';
import SupportRequestForm from './SupportRequestForm';

export default function ContactPage({onOpenReport}:{onOpenReport:()=>void}){
 return <div className="about-page">
  <section className="panel about-hero"><div className="about-mark"><Mail size={25}/></div><span className="eyebrow">CONTACT ROUTERGUARD</span><h2>How can we help?</h2><p>Send a plan question, product inquiry or general support request securely from your verified RouterGuard account.</p></section>
  <section className="panel about-contact">
   <SupportRequestForm kind="contact" title="Contact support" description="Enter a subject and explain what you need. We will reply to your verified signup email."/>
   <div className="contact-direct-links" aria-label="Direct contact details"><a href="mailto:cypherxsamii@gmail.com"><Mail size={17}/><span><small>Email us</small><b>cypherxsamii@gmail.com</b></span></a><a href="tel:+923393817860"><Phone size={17}/><span><small>Call us</small><b>+92 339 3817860</b></span></a></div>
   <div className="contact-report-separator"><span>Need to report a problem instead?</span><button type="button" className="contact-report-button" onClick={onOpenReport}><Flag size={15}/> Report an issue</button></div>
  </section>
  <p className="about-legal"><ShieldCheck size={14}/> Your request is sent to the RouterGuard support inbox. Your verified account email is used as the reply address; it cannot be replaced with an unverified address. Never share passwords, OTPs, recovery codes or router credentials.</p>
 </div>;
}
