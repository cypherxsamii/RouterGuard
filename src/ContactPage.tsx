import {Mail,MapPin,Phone} from 'lucide-react';

export default function ContactPage(){
 return <div className="about-page">
  <section className="panel about-hero"><div className="about-mark"><Mail size={25}/></div><span className="eyebrow">CONTACT ROUTERGUARD</span><h2>We’re here to help</h2><p>For product questions, technical support, feedback or business inquiries, use the contact details below. Please do not email router passwords, one-time codes, recovery codes or other sensitive credentials.</p></section>
  <section className="panel about-contact"><span className="eyebrow">SUPPORT &amp; INQUIRIES</span><h2>Get in touch</h2><div className="about-contact-row"><Mail size={17}/><div><small>Support email</small><a href="mailto:routerguard.official@gmail.com">routerguard.official@gmail.com</a></div></div><div className="about-contact-row"><Phone size={17}/><div><small>Phone</small><a href="tel:+923393817860">+92 339 3817860</a></div></div><div className="about-contact-row"><MapPin size={17}/><div><small>Address</small><span>Muzaffar Colony, Street 18, Samanabad, Faisalabad, Pakistan</span></div></div></section>
  <p className="about-legal">When reporting an issue, include the router brand/model and firmware version if known. Never share passwords, OTPs or private network captures in a public issue.</p>
 </div>;
}
