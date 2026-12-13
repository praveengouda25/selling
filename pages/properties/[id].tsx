import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { MdLocationOn } from "react-icons/md";
import Head from "next/head";
import { FormEvent, useState as useFormState } from "react";
import { GetServerSideProps } from "next";
import { configured, db, publicProperty } from "../../lib/supabase";

type PropertyDetails = {
  property_code: string;
  slug: string;
  title: string;
  category: string;
  property_type: string;
  location: string;
  area_sqft: number;
  description: string;
  bedrooms: number | null;
  bathrooms: number | null;
  image_urls: string[];
  expected_price: number;
  property_age_years: number | null;
  ownership_type: string | null;
  property_facing: string | null;
  amenities: string[];
  road_access: string | null;
  water_available: boolean | null;
  electricity_available: boolean | null;
  availability_status: string;
};

export const getServerSideProps: GetServerSideProps = async ({ params }) => {
  const routeId = String(params?.id || "");
  if (!configured()) return { props: { initialProperty: null } };
  try {
    const by = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(routeId) ? "id" : /^V9-/i.test(routeId) ? "property_reference" : "property_slug";
    const lookup = by === "property_reference" ? routeId.toUpperCase() : routeId;
    const rows = await db<any[]>("properties", `?${by}=eq.${encodeURIComponent(lookup)}&listing_status=eq.approved&limit=1`);
    if (!rows.length) return { notFound: true };
    const images = await db<any[]>("property_images", `?property_id=eq.${rows[0].id}&select=*&order=display_order.asc`);
    return { props: { initialProperty: publicProperty(rows[0], images) } };
  } catch { return { props: { initialProperty: null } }; }
};

export default function PropertyDetail({ initialProperty }: { initialProperty: PropertyDetails | null }) {
  const router = useRouter();
  const [property, setProperty] = useState<PropertyDetails | null>(initialProperty);
  const [activeImage, setActiveImage] = useState(0);
  const [loading, setLoading] = useState(!initialProperty);
  const [error, setError] = useState("");
  const [inquiryStatus, setInquiryStatus] = useFormState("");
  const [related, setRelated] = useState<PropertyDetails[]>([]);

  useEffect(() => {
    if (!router.isReady || typeof router.query.id !== "string") return;
    setLoading(true);
    fetch(`/api/properties/${encodeURIComponent(router.query.id)}`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || "Property not found.");
        setProperty(result);
        setActiveImage(0);
      })
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setLoading(false));
  }, [router.isReady, router.query.id]);

  const relatedCategory=property?.category;
  const currentCode=property?.property_code;
  useEffect(() => {
    if (!relatedCategory || !currentCode) return;
    fetch(`/api/properties?category=${encodeURIComponent(relatedCategory)}&limit=4`).then(r=>r.ok?r.json():[]).then(rows=>setRelated(rows.filter((row:PropertyDetails)=>row.property_code!==currentCode).slice(0,3))).catch(()=>setRelated([]));
  }, [relatedCategory, currentCode]);

  if (loading) {
    return <section className="section"><p>Loading property details...</p></section>;
  }
  if (!property) {
    return (
      <>
        <section className="page-hero"><h1>Property unavailable</h1></section>
        <section className="section"><p>{error || "This property could not be found."}</p><Link className="button button-gold" href="/properties">Browse properties</Link></section>
      </>
    );
  }

  const photos = property.image_urls.length ? property.image_urls : ["/real3.webp"];

  async function submitInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!property) return;
    const currentProperty = property;
    const form = event.currentTarget;
    const data = new FormData(form);
    setInquiryStatus("Sending...");
    try {
      const response = await fetch("/api/property-enquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ property_id: currentProperty.property_code, customer_name: data.get("customer_name"), mobile_number: data.get("mobile_number"), email: data.get("email"), message: data.get("message"), website: data.get("website") }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Unable to send your enquiry.");
      form.reset(); setInquiryStatus("Your enquiry was received.");
    } catch (reason) { setInquiryStatus(reason instanceof Error ? reason.message : "Unable to send your enquiry."); }
  }

  return (
    <>
      <Head><title>{property.title} | V9 Properties</title><meta name="description" content={`${property.title} in ${property.location}. ${property.area_sqft.toLocaleString()} sq ft ${property.property_type.toLowerCase()} property in Mysuru.`} />{process.env.NEXT_PUBLIC_SITE_URL&&<link rel="canonical" href={`${process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/,"")}/properties/${encodeURIComponent(property.slug || property.property_code.toLowerCase())}`} />}<meta property="og:title" content={`${property.title} | V9 Properties`} /><meta property="og:description" content={`${property.property_type} in ${property.location}`} />{photos[0] && <meta property="og:image" content={photos[0]} />}</Head>
      <section className="page-hero">
        <p className="eyebrow">{property.property_code} · {property.category} / {property.property_type}</p>
        <h1>{property.title}</h1>
      </section>
      <section className="property-detail-layout">
        <div>
          <Image className="property-detail-image" src={photos[activeImage]} alt={`${property.title} photo ${activeImage + 1}`} width={1200} height={800} unoptimized />
          {photos.length > 1 && (
            <div className="property-detail-thumbnails" aria-label="Property photo gallery">
              {photos.map((photo, index) => (
                <button
                  type="button"
                  className={index === activeImage ? "property-thumbnail active" : "property-thumbnail"}
                  key={photo}
                  onClick={() => setActiveImage(index)}
                  aria-label={`Show property photo ${index + 1}`}
                  aria-pressed={index === activeImage}
                >
                  <Image src={photo} alt="" width={176} height={136} unoptimized />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="property-detail-copy">
          <p className="eyebrow dark">APPROVED PROPERTY</p>
          <h2>{property.title}</h2>
          <p><MdLocationOn /> {property.location.toLowerCase().includes("mysuru") ? property.location : `${property.location}, Mysuru`}</p>
          <div className="property-detail-facts">
            <span><strong>Type</strong>{property.property_type}</span>
            <span><strong>Price</strong>₹{property.expected_price.toLocaleString("en-IN")}</span>
            <span><strong>Area</strong>{property.area_sqft.toLocaleString()} sq ft</span>
            {property.bedrooms !== null && <span><strong>Bedrooms</strong>{property.bedrooms}</span>}
            {property.bathrooms !== null && <span><strong>Bathrooms</strong>{property.bathrooms}</span>}
            {property.property_age_years !== null && <span><strong>Property age</strong>{property.property_age_years} years</span>}
            {property.property_facing && <span><strong>Facing</strong>{property.property_facing}</span>}
            {property.ownership_type && <span><strong>Ownership</strong>{property.ownership_type}</span>}
            <span><strong>Availability</strong>{property.availability_status.replaceAll("_", " ")}</span>
          </div>
          {(property.road_access || property.water_available !== null || property.electricity_available !== null || property.amenities.length > 0) && <div className="property-detail-extras">
            <h3>Property information</h3>
            {property.road_access && <p><strong>Road access:</strong> {property.road_access}</p>}
            {property.water_available !== null && <p><strong>Water:</strong> {property.water_available ? "Available" : "Not available"}</p>}
            {property.electricity_available !== null && <p><strong>Electricity:</strong> {property.electricity_available ? "Available" : "Not available"}</p>}
            {property.amenities.length > 0 && <p><strong>Amenities:</strong> {property.amenities.join(", ")}</p>}
          </div>}
          <p>{property.description}</p>
          <p>Seller identity and private contact information are not displayed publicly.</p>
          <Link className="button button-gold" href="/contact">Contact V9 Properties</Link>
          <form className="form-panel" onSubmit={submitInquiry}>
            <h3>Enquire about this property</h3>
            <div className="form-grid">
              <label className="full">Full Name<input name="customer_name" required minLength={2} /></label>
              <label>Email<input name="email" type="email" required /></label>
              <label>Mobile Number<input name="mobile_number" type="tel" /></label>
              <label className="full">Message<textarea name="message" required minLength={5} defaultValue={`I am interested in ${property.title}. Please contact me with more details.`} /></label>
              <label aria-hidden="true" style={{ position: "absolute", left: "-10000px" }}>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
              <button className="button button-gold full" type="submit">Send Property Enquiry</button>
              {inquiryStatus && <p className="full" role="status">{inquiryStatus}</p>}
            </div>
          </form>
        </div>
      </section>
      {related.length>0&&<section className="section"><h2>Related properties</h2><div className="property-grid">{related.map(item=><article className="property-card" key={item.property_code}><div className="property-image" style={{backgroundImage:`url("${item.image_urls?.[0]||"/real3.webp"}")`}}/><div className="property-body"><p className="property-type">{item.property_type}</p><h3>{item.title}</h3><p>{item.location}</p><Link className="card-link" href={`/properties/${item.slug||item.property_code.toLowerCase()}`}>View Property</Link></div></article>)}</div></section>}
    </>
  );
}
