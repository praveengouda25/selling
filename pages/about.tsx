import Head from "next/head";
import Image from "next/image";

const teamMembers = [
  { name: "Manjunatha M.B.", designation: "Proprietor", image: "/team/manjunatha-mb.jpeg", alt: "Manjunatha M.B., Proprietor at V9 Properties" },
  { name: "Thontadarya K.N.", designation: "Legal Adviser", image: "/team/thontadarya.jpeg", alt: "Thontadarya K.N., Legal Adviser to V9 Properties" },
  { name: "Ravishankar P.", designation: "Office Executive", image: "/team/ravishankara-p.jpeg", alt: "Ravishankar P., Office Executive at V9 Properties" },
];

export default function About() {
  return <>
    <Head>
      <title>About V9 Properties Mysuru | Local Real Estate Guidance</title>
      <meta name="description" content="Meet V9 Properties in Mysuru. Learn about our customer-focused real estate services, professional property guidance, vision, mission and team." />
    </Head>
    <section className="page-hero"><p className="eyebrow">ABOUT V9 PROPERTIES</p><h1>Building Trust Through Every Property Decision.</h1><p>A Mysuru-focused real estate partner for buyers, sellers, and property seekers.</p></section>
    <section className="content-grid about-intro">
      <div><p className="eyebrow dark">ABOUT V9 PROPERTIES</p><h2>Local understanding. Clear guidance.</h2><p>V9 Properties helps people make informed property decisions in Mysuru. We listen to each customer’s needs, explain the available options clearly, and offer practical assistance throughout the buying or selling journey.</p><p>Our work includes residential homes, apartments, villas, commercial spaces, residential plots and land. Every recommendation is shaped around the customer’s location, intended use, timing and budget.</p></div>
      <div><p className="eyebrow dark">OUR VISION</p><h2>A trusted name for Mysuru real estate</h2><p>To make property discovery and consultation clear, accessible and dependable, while building lasting relationships through local knowledge and responsible service.</p><p className="eyebrow dark">OUR MISSION</p><h2>Support the right decision</h2><p>We connect customer requirements with suitable property opportunities, share information transparently and coordinate professional assistance through each important step.</p></div>
    </section>
    <section className="section ivory about-values">
      <div className="about-value-grid">
        <article><p className="eyebrow dark">WHY CHOOSE V9</p><h2>Property guidance built around you</h2><p>Local market understanding, responsive communication and careful attention to your stated needs help make the search more focused.</p></article>
        <article><p className="eyebrow dark">OUR COMMITMENT</p><h2>Clear information at every step</h2><p>We aim for transparent property dealings, respectful customer service and straightforward updates. We do not promise outcomes or replace independent legal and financial advice.</p></article>
        <article><p className="eyebrow dark">OUR SERVICES</p><h2>Support for different property needs</h2><p>Our real estate services include buyer and seller assistance for residential homes, apartments, villas, commercial properties, plots and land, along with property viewing coordination and documentation assistance.</p></article>
      </div>
    </section>
    <section className="section about-services">
      <div className="section-heading centered"><div><p className="eyebrow dark">CUSTOMER-FOCUSED PROPERTY SOLUTIONS</p><h2>Professional assistance from search to next steps</h2><p>Practical support for buyers, sellers, landowners and investors in Mysuru.</p></div></div>
      <div className="about-service-grid">
        <article><h3>Property discovery</h3><p>Explore available residential, commercial, plot and land opportunities according to your preferred location and budget.</p></article>
        <article><h3>Buyer and seller guidance</h3><p>Get help understanding listing information, preparing for a property viewing and coordinating communication between interested parties.</p></article>
        <article><h3>Documentation coordination</h3><p>We can help connect customers with qualified legal professionals for independent property and document guidance.</p></article>
      </div>
    </section>
    <section className="section ivory about-team" aria-labelledby="about-team-heading">
      <div className="section-heading centered"><div><p className="eyebrow dark">MEET OUR TEAM</p><h2 id="about-team-heading">Local expertise, personal guidance</h2><p>Meet the people supporting your property journey with V9 Properties.</p></div></div>
      <div className="team-grid">
        {teamMembers.map((member) => <article className="team-card about-team-card" key={member.name}>
          <div className="about-team-photo-frame"><Image src={member.image} alt={member.alt} width={480} height={600} className="team-photo" /></div>
          <div className="team-card-copy"><h3>{member.name}</h3><p>{member.designation}</p></div>
        </article>)}
      </div>
    </section>
    <section className="section ivory"><div className="section-heading centered"><div><p className="eyebrow dark">OUR APPROACH</p><h2>Six steps, one clear journey</h2></div></div><div className="timeline">{["Understand","Explore","Evaluate","Guide","Connect","Complete"].map((x,i)=><div key={x}><span>{i+1}</span><h3>{x}</h3></div>)}</div></section>
  </>;
}
