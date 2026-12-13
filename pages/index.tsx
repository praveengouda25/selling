import Link from "next/link";
import Image from "next/image";
import Head from "next/head";
import { useEffect, useState } from "react";
import { MdHome, MdLocationOn, MdBusiness, MdTerrain, MdArrowForward, MdPhone } from "react-icons/md";

const locations = ["Mysuru", "Varuna", "Vijayanagar", "Hebbal", "Hootagalli", "Bogadi", "JP Nagar", "Dattagalli", "Kuvempunagar", "Nanjangud", "Hunsur"];
const categories = [
  ["Residential", <MdHome key="home" />, "/properties?category=Residential"],
  ["Commercial", <MdBusiness key="business" />, "/properties?category=Commercial"],
  ["Plots & Sites", <MdTerrain key="plots" />, "/properties?category=Plots"],
  ["Agricultural Land", <MdTerrain key="land" />, "/properties?category=Agricultural"],
];

const homeFaqs = [
  { question: "How can I buy a property in Mysuru through V9 Properties?", answer: "Tell V9 Properties Mysuru what you are looking for, including your preferred area, property type and budget. The team can help you review suitable available listings, arrange a viewing and coordinate the next steps." },
  { question: "What types of properties are available through V9 Properties?", answer: "Depending on current verified availability, customers can enquire about homes, apartments, villas, residential plots, commercial properties and agricultural land in Mysuru and nearby areas." },
  { question: "How can I find residential plots and land in Mysuru?", answer: "Browse the current property listings or contact the team with your preferred locality, plot size and budget. V9 Properties can help identify residential plots in Mysuru that match your requirements." },
  { question: "Can I find houses, apartments and villas for sale?", answer: "Yes. Contact V9 Properties with your preferred neighbourhood, size and budget to ask about houses for sale in Mysuru, apartments and villas that are currently available." },
  { question: "Does V9 Properties help with commercial properties in Mysuru?", answer: "The team assists customers looking for commercial properties in Mysuru, including suitable spaces and land. Share your intended use, preferred location and budget for focused guidance." },
  { question: "How can I submit my property for sale?", answer: "Use the Submit Property page to share the property details, seller contact information and at least one clear photograph. Submissions are reviewed before an approved listing is published." },
  { question: "How can I contact V9 Properties for property inquiries?", answer: "Use the contact form, call the team, or send an inquiry from an individual property page. Include the property reference when asking about a specific listing." },
  { question: "Can V9 Properties help with property-related legal guidance?", answer: "V9 Properties can help coordinate access to qualified legal professionals for property-related questions and document review. Legal advice and title opinions should come from the appointed professional." },
  { question: "Why should I choose V9 Properties to buy or sell in Mysuru?", answer: "V9 Properties focuses on local knowledge, clear communication and customer-focused support. The team helps buyers compare options and helps sellers present their property for review and buyer inquiries." },
];

export default function Home() {
  const [properties,setProperties]=useState<any[]>([]);
  useEffect(()=>{fetch("/api/properties?limit=3").then(r=>r.ok?r.json():[]).then(rows=>setProperties(rows.slice(0,3))).catch(()=>setProperties([]));},[]);
  return (
    <>
      <Head>
        <title>V9 Properties Mysuru | Properties for Sale, Plots &amp; Homes</title>
        <meta name="description" content="Explore properties for sale in Mysuru with V9 Properties. Get local guidance on homes, apartments, commercial properties, residential plots and land." />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: homeFaqs.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
        }) }} />
      </Head>
      <section className="hero">
        <div className="hero-visual">
          <Image
            src="/v9-hero-keys.jpg"
            alt="A toy home and keys on a wooden table"
            fill
            priority
            sizes="100vw"
            className="hero-artwork"
          />
        </div>
        <div className="hero-overlay" aria-hidden="true" />
        <div className="hero-content">
          <p className="eyebrow">PREMIUM REAL ESTATE · MYSURU</p>
          <h1>Find Your Perfect Property in Mysuru</h1>
          <p>Explore residential properties, commercial spaces, plots, and land opportunities across Mysuru with V9 Properties.</p>
          <div className="hero-actions">
            <Link className="button button-gold" href="/properties">Explore Properties</Link>
            <Link className="button button-outline" href="/sell-property">Sell Your Property</Link>
            <Link className="button button-light" href="/contact">Contact Us</Link>
          </div>
          <div className="hero-highlights" aria-label="V9 Properties commitments">
            <span>Mysuru-first expertise</span>
            <span>Approved listings</span>
            <span>Personal guidance</span>
          </div>
        </div>
      </section>

      <section className="search-panel">
        <form action="/properties" className="property-search">
          <label>Category<select name="category"><option>All Categories</option><option>Residential</option><option>Commercial</option><option>Plots</option><option>Agricultural Land</option></select></label>
          <label>Property Type<select name="type"><option>All Types</option><option>House</option><option>Apartment</option><option>Villa</option><option>Plot</option><option>Land</option></select></label>
          <label>Location<select name="location"><option>All Mysuru Locations</option>{locations.map(x => <option key={x}>{x}</option>)}</select></label>
          <label>Min Budget<input name="min" type="number" placeholder="₹ 0" /></label>
          <label>Max Budget<input name="max" type="number" placeholder="₹ 5 Cr" /></label>
          <button className="button button-gold" type="submit">Search</button>
        </form>
      </section>

      <section className="section">
        <div className="section-heading"><div><p className="eyebrow dark">CURATED FOR YOU</p><h2>Featured Properties</h2></div><Link href="/properties">View All <MdArrowForward /></Link></div>
        {properties.length>0?<div className="property-grid">{properties.map((p:any)=><article className="property-card" key={p.property_code}><div className="property-image" style={{backgroundImage:`url("${p.image_urls?.[0] || "/real3.webp"}")`}}>{p.image_urls?.length>1&&<span>{p.image_urls.length} photos</span>}</div><div className="property-body"><p className="property-type">{p.property_type}</p><h3>{p.title}</h3><p className="property-location"><MdLocationOn /> {p.location.toLowerCase().includes("mysuru") ? p.location : `${p.location}, Mysuru`}</p><div className="property-meta"><span>{p.area_sqft} sq ft</span><span>{p.property_code}</span></div><Link href={`/properties/${p.slug || p.property_code.toLowerCase()}`} className="card-link">View Property <MdArrowForward /></Link></div></article>)}</div>:<div className="form-panel" style={{margin:"0",maxWidth:"none"}}><p>Approved property listings will appear here once available.</p></div>}
      </section>

      <section className="section ivory">
        <div className="section-heading centered"><div><p className="eyebrow dark">EXPLORE BY CATEGORY</p><h2>Property Categories</h2></div></div>
        <div className="category-grid">{categories.map(([name, icon, href]) => <Link href={href as string} className="category-card" key={name as string}><span>{icon}</span><h3>{name}</h3><p>Explore properties <MdArrowForward /></p></Link>)}</div>
      </section>

      <section className="section why-section">
        <div><p className="eyebrow dark">WHY V9 PROPERTIES</p><h2>Guidance you can trust in every property decision.</h2></div>
        <div className="why-grid">
          {["Mysuru-focused expertise","Transparent property information","Personalised guidance","Privacy-first process","Documentation assistance","End-to-end support"].map((x, i) => <div key={x}><strong>0{i + 1}</strong><p>{x}</p></div>)}
        </div>
      </section>

      <section className="section dark-section">
        <div className="section-heading centered"><div><p className="eyebrow">OUR SERVICES</p><h2>Complete Real Estate Assistance</h2></div></div>
        <div className="services-grid">
          {["Property Buying","Property Selling","Documentation","Consultation","Property Assistance","Legal Guidance"].map(name => <article key={name}><h3>{name}</h3><p>{name === "Legal Guidance" ? "Facilitating access to qualified legal professionals for property-related verification." : `Personalised ${name.toLowerCase()} support across Mysuru.`}</p><Link href="/contact">Contact Us <MdArrowForward /></Link></article>)}
        </div>
      </section>

      <section className="section">
        <div className="section-heading centered"><div><p className="eyebrow dark">OUR APPROACH</p><h2>From Requirement to Right Property</h2></div></div>
        <div className="timeline">{["Understand","Explore","Evaluate","Guide","Connect","Complete"].map((x,i)=><div key={x}><span>{i+1}</span><h3>{x}</h3></div>)}</div>
      </section>

      <section className="section ivory">
        <div className="process-grid"><div><p className="eyebrow dark">BUYING PROCESS</p><h2>Buy with confidence</h2><ol><li>Share your requirement</li><li>Review suitable options</li><li>Visit and evaluate</li><li>Coordinate documentation</li></ol></div><div><p className="eyebrow dark">SELLING PROCESS</p><h2>Sell with clarity</h2><ol><li>Submit property details</li><li>Admin verification</li><li>Approved public listing</li><li>Buyer enquiry coordination</li></ol></div></div>
      </section>

      <section className="section home-faq-section" aria-labelledby="home-faq-heading">
        <div className="section-heading centered"><div><p className="eyebrow dark">MYSURU PROPERTY GUIDE</p><h2 id="home-faq-heading">Frequently Asked Questions</h2><p>Helpful answers for buyers and sellers exploring real estate in Mysuru.</p></div></div>
        <div className="faq-list">
          {homeFaqs.map(({ question, answer }) => <details className="faq-item" key={question}>
            <summary>{question}<span aria-hidden="true">+</span></summary>
            <div className="faq-answer"><p>{answer}</p></div>
          </details>)}
        </div>
      </section>

      <section className="cta-section">
        <div><p className="eyebrow">PROPERTY CONSULTATION</p><h2>Planning a property decision?</h2><p>Speak with V9 Properties for clear, practical guidance.</p></div>
        <div><a className="button button-gold" href="tel:+916366915069"><MdPhone /> Call Us</a><Link className="button button-outline" href="/contact">Send Enquiry</Link></div>
      </section>
    </>
  );
}
