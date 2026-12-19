import {Flag} from 'lucide-react';
import SupportRequestForm from './SupportRequestForm';

export default function ReportPage(){
 return <div className="about-page">
  <section className="panel about-hero"><div className="about-mark"><Flag size={25}/></div><span className="eyebrow">REPORT TO ROUTERGUARD</span><h2>Report an issue</h2><p>Report bugs, security concerns, account problems, abuse or any other issue for review.</p></section>
  <section className="panel about-contact"><SupportRequestForm kind="report" title="Submit a report" description="Describe the issue clearly. Do not include passwords, OTPs, recovery codes or private router credentials."/></section>
 </div>;
}
