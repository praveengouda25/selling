import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import Image from "next/image";

const MAX_PROPERTY_IMAGES = 5;
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
const amenityOptions = ["Balcony", "Covered Parking", "Lift", "Garden", "Security", "Solar", "Clubhouse", "Drainage"];

type SelectedImage = { file: File; url: string };

export default function SellProperty() {
  const [status, setStatus] = useState("");
  const [categories, setCategories] = useState<string[]>([]);
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [primaryImage, setPrimaryImage] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const previewUrls = useRef(new Set<string>());

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrls.current.clear();
  }, []);

  useEffect(() => {
    fetch("/api/catalog/categories").then((response) => response.ok ? response.json() : []).then((rows) => setCategories(rows.map((row: { name: string }) => row.name))).catch(() => setCategories([]));
  }, []);

  function chooseImages(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = "";
    if (!selected.length) return;
    if (images.length + selected.length > MAX_PROPERTY_IMAGES) {
      setStatus(`Choose no more than ${MAX_PROPERTY_IMAGES} property photos in total.`);
      return;
    }
    if (selected.some((image) => image.size <= 0 || image.size > MAX_IMAGE_SIZE_BYTES)) {
      setStatus("Each property photo must be larger than 0 bytes and no larger than 5 MB.");
      return;
    }
    if (selected.some((image) => !allowedTypes.includes(image.type))) {
      setStatus("Use JPEG, PNG, or WebP photos.");
      return;
    }
    const added = selected.map((file) => {
      const url = URL.createObjectURL(file);
      previewUrls.current.add(url);
      return { file, url };
    });
    setImages((current) => [...current, ...added]);
    if (images.length === 0) setPrimaryImage(0);
    setStatus("");
  }

  function removeImage(index: number) {
    const removed = images[index];
    if (removed) {
      URL.revokeObjectURL(removed.url);
      previewUrls.current.delete(removed.url);
    }
    const nextLength = images.length - 1;
    setImages((current) => current.filter((_, fileIndex) => fileIndex !== index));
    setPrimaryImage((current) => current === index ? (nextLength ? Math.min(index, nextLength - 1) : 0) : current > index ? current - 1 : current);
    setStatus("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (images.length < 1) {
      setStatus("Add at least one property photo before submitting.");
      return;
    }
    if (images.length > MAX_PROPERTY_IMAGES || primaryImage < 0 || primaryImage >= images.length) {
      setStatus("Choose between one and five photos and select a primary image.");
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = new FormData();
    const scalarFields = [
      "title", "category", "property_type", "property_location", "location", "city", "locality",
      "area_sqft", "expected_price", "description", "bedrooms", "bathrooms", "property_status",
      "property_age_years", "ownership_type", "property_facing", "road_access", "water_available",
      "electricity_available", "seller_full_name", "seller_occupation", "seller_phone", "seller_email", "preferred_contact",
    ];
    scalarFields.forEach((field) => {
      const value = formData.get(field);
      if (value && String(value).trim()) payload.append(field, String(value).trim());
    });
    payload.append("amenities", JSON.stringify(formData.getAll("amenities").map(String)));
    payload.append("ownership_confirmation", String(formData.get("ownership_confirmation") === "true"));
    payload.append("terms_confirmation", String(formData.get("terms_confirmation") === "true"));
    payload.append("primary_image_index", String(primaryImage));
    images.forEach(({ file }) => payload.append("images", file));

    setSubmitting(true);
    setStatus("Submitting property and photos...");
    try {
      const response = await fetch("/api/properties", { method: "POST", body: payload });
      const result = await response.json();
      if (!response.ok) {
        setStatus(result.detail || "Unable to submit. Check the property details and try again.");
        return;
      }
      form.reset();
      images.forEach(({ url }) => { URL.revokeObjectURL(url); previewUrls.current.delete(url); });
      setImages([]);
      setPrimaryImage(0);
      setStatus(`Submitted successfully. Property ID: ${result.property_code}. Status: Pending Approval. ${result.image_count} photo(s) uploaded.`);
    } catch {
      setStatus("Unable to reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return <>
    <section className="page-hero">
      <p className="eyebrow">SELL WITH V9 PROPERTIES</p>
      <h1>Have a Property to Sell in Mysuru?</h1>
      <p>List your property with V9 Properties and connect with potential buyers through our property platform.</p>
    </section>
    <form className="form-panel seller-property-form" onSubmit={submit}>
      <h2>Property Submission</h2>
      <p className="form-intro">Share the details you know. Optional fields can be left blank and updated later.</p>
      <div className="form-grid">
        <div className="form-section-title full"><h3>Property details</h3><p>Tell us about the property and its location.</p></div>
        <label className="full">Property Title<input name="title" required maxLength={255} placeholder="Example: Residential plot in Bogadi" /></label>
        <label>Property Category<select name="category" required>{(categories.length ? categories : ["Residential", "Commercial", "Plots", "Agricultural Land"]).map((category) => <option key={category}>{category}</option>)}</select></label>
        <label>Property Type<select name="property_type"><option>House</option><option>Apartment</option><option>Villa</option><option>Commercial Space</option><option>Plot</option><option>Land</option></select></label>
        <label className="full">Property Location<input name="location" required maxLength={255} placeholder="Locality and landmark in Mysuru" /></label>
        <label>City<input name="city" defaultValue="Mysuru" maxLength={120} /></label>
        <label>Locality<input name="locality" maxLength={120} placeholder="Neighbourhood" /></label>
        <label>Area in Square Feet<input name="area_sqft" required type="number" min="1" step="0.01" /></label>
        <label>Expected Price (Private)<input name="expected_price" required type="number" min="1" step="0.01" /></label>
        <label>Bedrooms<input name="bedrooms" type="number" min="0" step="1" /></label>
        <label>Bathrooms<input name="bathrooms" type="number" min="0" step="1" /></label>
        <label>Property Age (years)<input name="property_age_years" type="number" min="0" max="200" step="1" placeholder="Optional" /></label>
        <label>Ownership Type<select name="ownership_type" defaultValue=""><option value="">Select if known</option><option>Freehold</option><option>Leasehold</option><option>Joint Ownership</option><option>Other</option></select></label>
        <label>Property Facing<select name="property_facing" defaultValue=""><option value="">Select if known</option>{["North", "South", "East", "West", "North-East", "North-West", "South-East", "South-West"].map((direction) => <option key={direction}>{direction}</option>)}</select></label>
        <label>Availability Status<select name="property_status" defaultValue="available"><option value="available">Available</option><option value="under_offer">Under Offer</option><option value="sold">Sold</option><option value="rented">Rented</option></select></label>
        <label>Road Access<input name="road_access" maxLength={200} placeholder="Example: 30 ft road" /></label>
        <label>Water Availability<select name="water_available" defaultValue=""><option value="">Not specified</option><option value="true">Available</option><option value="false">Not available</option></select></label>
        <label>Electricity Availability<select name="electricity_available" defaultValue=""><option value="">Not specified</option><option value="true">Available</option><option value="false">Not available</option></select></label>
        <fieldset className="amenities-fieldset full"><legend>Amenities and Facilities <span>(optional)</span></legend><div className="amenity-options">{amenityOptions.map((amenity) => <label key={amenity}><input type="checkbox" name="amenities" value={amenity} /> {amenity}</label>)}</div></fieldset>
        <label className="full">Property Description<textarea name="description" required maxLength={12000} placeholder="Share useful details about the property, surroundings and features." /></label>

        <div className="form-section-title full"><h3>Property images</h3><p>Upload 1 to 5 JPEG, PNG or WebP photos (5 MB maximum each). Choose the image shown first.</p></div>
        <label className="full">Add Photos<input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple required={images.length === 0} onChange={chooseImages} /></label>
        <p className="image-selection-count full" aria-live="polite">{images.length} of {MAX_PROPERTY_IMAGES} images selected · at least 1 required</p>
        {images.length > 0 && <div className="property-image-previews full" aria-label="Selected property photos">
          {images.map((image, index) => <div className={`property-image-preview ${primaryImage === index ? "is-primary" : ""}`} key={`${image.file.name}-${index}`}>
            <Image src={image.url} alt={`Selected property photo ${index + 1}`} width={240} height={160} unoptimized />
            <span>{image.file.name}</span>
            <label className="primary-image-option"><input type="radio" name="primary_image" checked={primaryImage === index} onChange={() => setPrimaryImage(index)} /> Primary image</label>
            <button type="button" onClick={() => removeImage(index)} aria-label={`Remove ${image.file.name}`}>Remove</button>
          </div>)}
        </div>}

        <div className="form-section-title full"><h3>Seller information</h3><p>Your details are used to coordinate the property review and buyer inquiries.</p></div>
        <label>Seller Full Name<input name="seller_full_name" required maxLength={160} /></label>
        <label>Seller Occupation<input name="seller_occupation" maxLength={120} placeholder="Optional" /></label>
        <label>Mobile Number<input name="seller_phone" required type="tel" maxLength={20} /></label>
        <label>Email<input name="seller_email" required type="email" maxLength={254} /></label>
        <label>Preferred Contact<select name="preferred_contact"><option>Phone</option><option>WhatsApp</option><option>Email</option></select></label>
        <label className="full"><input name="ownership_confirmation" value="true" type="checkbox" required /> I confirm ownership or authority to submit this property.</label>
        <label className="full"><input name="terms_confirmation" value="true" type="checkbox" required /> I agree to the Privacy Policy and Terms &amp; Conditions.</label>
        <button className="button button-gold full" type="submit" disabled={submitting}>{submitting ? "Submitting..." : "Submit Property for Review"}</button>
        {status ? <p className="full" role="status">{status}</p> : null}
      </div>
    </form>
  </>;
}
