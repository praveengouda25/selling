import Link from "next/link";
import Image from "next/image";
import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from "react";

type PropertyApprovalStatus = "pending" | "approved" | "rejected" | "draft" | "archived";
type AdminImage = { id: string; image_url: string; storage_path: string; is_primary: boolean; display_order: number };
type EditImage = { kind: "existing"; id: string; image_url: string; is_primary: boolean } | { kind: "new"; file: File; image_url: string; is_primary: boolean };

type AdminProperty = {
  id: string;
  property_code: string;
  title: string;
  category: string;
  property_type: string;
  location: string;
  area_sqft: number;
  expected_price: number;
  description: string;
  bedrooms: number | null;
  bathrooms: number | null;
  approval_status: PropertyApprovalStatus;
  availability_status: string;
  property_status: string;
  property_age_years: number | null;
  ownership_type: string | null;
  property_facing: string | null;
  amenities: string[];
  road_access: string | null;
  water_available: boolean | null;
  electricity_available: boolean | null;
  city: string;
  locality: string | null;
  rejection_feedback: string | null;
  image_urls: string[];
  images: AdminImage[];
  is_featured: boolean;
  is_verified: boolean;
  seller: {
    full_name: string;
    email: string | null;
    phone: string;
    occupation: string;
    preferred_contact: string;
    ownership_confirmation: boolean;
  };
};

type StatusFilter = "all" | PropertyApprovalStatus;
type PropertyEditor = {
  id: string;
  property_title: string;
  property_category: string;
  property_type: string;
  property_location: string;
  city: string;
  locality: string;
  area_sqft: string;
  expected_price: string;
  bedrooms: string;
  bathrooms: string;
  property_description: string;
  listing_status: PropertyApprovalStatus;
  property_status: string;
  property_age_years: string;
  ownership_type: string;
  property_facing: string;
  amenities: string;
  road_access: string;
  water_available: "true" | "false" | "";
  electricity_available: "true" | "false" | "";
  is_featured: boolean;
  is_verified: boolean;
  seller_full_name: string;
  seller_occupation: string;
  seller_phone: string;
  seller_email: string;
  preferred_contact: string;
  ownership_confirmation: boolean;
  images: EditImage[];
};


export default function AdminProperties() {
  const [properties, setProperties] = useState<AdminProperty[]>([]);
  const [filter, setFilter] = useState<StatusFilter>("pending");
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [location, setLocation] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [editor, setEditor] = useState<PropertyEditor | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const editPreviewUrls = useRef(new Set<string>());

  useEffect(() => () => {
    editPreviewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    editPreviewUrls.current.clear();
  }, []);

  const loadProperties = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/properties");
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setStatus("Your administrator session expired. Please sign in again.");
        } else {
          setStatus(result.detail || "Could not load property submissions.");
        }
        return;
      }
      setProperties(result);
      setStatus("");
    } catch {
      setStatus("Unable to reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProperties();
  }, [loadProperties]);

  async function review(property: AdminProperty, action: "approve" | "reject") {
    const note = feedback[property.id]?.trim() || "";
    if (action === "reject" && !note) {
      setStatus("Add a short reason before rejecting this submission.");
      return;
    }

    setBusyId(property.id);
    setStatus("");
    try {
      const response = await fetch(`/api/admin/properties/${property.id}/${action}`, {
        method: "POST",
        headers: {
          ...(action === "reject" ? { "Content-Type": "application/json" } : {}),
        },
        ...(action === "reject" ? { body: JSON.stringify({ feedback: note }) } : {}),
      });
      const result = await response.json();
      if (!response.ok) {
        setStatus(result.detail || `Unable to ${action} this property.`);
        return;
      }
      setProperties((current) => current.map((item) =>
        item.id === property.id
          ? { ...item, approval_status: result.approval_status, rejection_feedback: action === "reject" ? note : null }
          : item,
      ));
      setStatus(`${property.property_code} ${action === "approve" ? "approved and published" : "rejected"}.`);
    } catch {
      setStatus(`Unable to ${action} this property. Please try again.`);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteProperty(property: AdminProperty) {
    if (!window.confirm(`Permanently delete ${property.property_code} (${property.title})? This cannot be undone.`)) {
      return;
    }

    setBusyId(property.id);
    setStatus("");
    try {
      const response = await fetch(`/api/admin/properties/${property.id}/delete`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) {
        setStatus(result.detail || "Unable to delete this property.");
        return;
      }

      setProperties((current) => current.filter((item) => item.id !== property.id));
      setStatus(`${property.property_code} deleted.`);
    } catch {
      setStatus("Unable to delete this property. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleFlag(property: AdminProperty, action: "feature" | "unfeature" | "verify" | "unverify") {
    try {
      const response = await fetch(`/api/admin/properties/${property.id}/${action}`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Unable to update property.");
      setProperties(rows => rows.map(row => row.id === property.id ? { ...row, is_featured: result.is_featured ?? row.is_featured, is_verified: result.is_verified ?? row.is_verified } : row));
      setStatus(`${property.property_code} updated.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Unable to update property."); }
  }

  const visibleProperties = filter === "all"
    ? properties
    : properties.filter((property) => property.approval_status === filter);
  const filteredProperties = visibleProperties.filter((property) =>
    (category === "all" || property.category === category) &&
    property.location.toLowerCase().includes(location.toLowerCase()) &&
    (!search || property.property_code.toLowerCase().includes(search.toLowerCase()) || property.title.toLowerCase().includes(search.toLowerCase()))
  ).filter(property => (!minPrice || property.expected_price >= Number(minPrice)) && (!maxPrice || property.expected_price <= Number(maxPrice)));

  function editProperty(property: AdminProperty) {
    setEditor({
      id: property.id,
      property_title: property.title, property_category: property.category, property_type: property.property_type,
      property_location: property.location, city: property.city || "Mysuru", locality: property.locality || "",
      area_sqft: String(property.area_sqft), expected_price: String(property.expected_price),
      bedrooms: property.bedrooms === null ? "" : String(property.bedrooms), bathrooms: property.bathrooms === null ? "" : String(property.bathrooms),
      property_description: property.description, listing_status: property.approval_status,
      property_status: property.property_status || property.availability_status || "available",
      property_age_years: property.property_age_years === null ? "" : String(property.property_age_years),
      ownership_type: property.ownership_type || "", property_facing: property.property_facing || "",
      amenities: (property.amenities || []).join(", "), road_access: property.road_access || "",
      water_available: property.water_available === null ? "" : String(property.water_available) as "true" | "false",
      electricity_available: property.electricity_available === null ? "" : String(property.electricity_available) as "true" | "false",
      is_featured: property.is_featured, is_verified: property.is_verified,
      seller_full_name: property.seller.full_name, seller_occupation: property.seller.occupation || "",
      seller_phone: property.seller.phone, seller_email: property.seller.email || "",
      preferred_contact: property.seller.preferred_contact || "Phone",
      ownership_confirmation: property.seller.ownership_confirmation !== false,
      images: (property.images || []).map((image): EditImage => ({ kind: "existing", id: image.id, image_url: image.image_url, is_primary: image.is_primary })),
    });
    setStatus("");
  }

  function closeEditor() {
    editor?.images.forEach((image) => { if (image.kind === "new") { URL.revokeObjectURL(image.image_url); editPreviewUrls.current.delete(image.image_url); } });
    setEditor(null);
  }

  function updateEditor<K extends keyof PropertyEditor>(key: K, value: PropertyEditor[K]) {
    setEditor((current) => current ? { ...current, [key]: value } : current);
  }

  function updateSellerEditor(key: "seller_full_name" | "seller_occupation" | "seller_phone" | "seller_email" | "preferred_contact" | "ownership_confirmation", value: string | boolean) {
    setEditor((current) => current ? { ...current, [key]: value } : current);
  }

  function addEditImages(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = "";
    if (!selected.length || !editor) return;
    if (editor.images.length + selected.length > 5) { setStatus("A property can have no more than five images."); return; }
    if (selected.some((file) => file.size <= 0 || file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      setStatus("Use JPEG, PNG, or WebP images no larger than 5 MB each.");
      return;
    }
    const newImages: EditImage[] = selected.map((file) => {
      const url = URL.createObjectURL(file);
      editPreviewUrls.current.add(url);
      return { kind: "new", file, image_url: url, is_primary: false };
    });
    setEditor((current) => current ? { ...current, images: [...current.images, ...newImages] } : current);
    setStatus("");
  }

  function setPrimaryImage(index: number) {
    setEditor((current) => current ? { ...current, images: current.images.map((image, imageIndex) => ({ ...image, is_primary: imageIndex === index })) } : current);
  }

  function removeEditImage(index: number) {
    const image = editor?.images[index];
    if (image?.kind === "new") { URL.revokeObjectURL(image.image_url); editPreviewUrls.current.delete(image.image_url); }
    setEditor((current) => {
      if (!current) return current;
      const images = current.images.filter((_, imageIndex) => imageIndex !== index);
      if (images.length && !images.some((item) => item.is_primary)) images[0] = { ...images[0], is_primary: true };
      return { ...current, images };
    });
  }

  function moveEditImage(index: number, direction: -1 | 1) {
    setEditor((current) => {
      if (!current) return current;
      const target = index + direction;
      if (target < 0 || target >= current.images.length) return current;
      const images = [...current.images];
      [images[index], images[target]] = [images[target], images[index]];
      return { ...current, images };
    });
  }

  async function savePropertyEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    if (editor.images.length < 1 || editor.images.length > 5 || editor.images.filter((image) => image.is_primary).length !== 1) {
      setStatus("Keep between one and five photos and choose one primary image.");
      return;
    }
    const newFiles: File[] = [];
    const imageManifest = editor.images.map((image) => {
      if (image.kind === "existing") return { kind: "existing", id: image.id, is_primary: image.is_primary };
      const upload_index = newFiles.length;
      newFiles.push(image.file);
      return { kind: "new", upload_index, is_primary: image.is_primary };
    });
    const formData = new FormData();
    formData.append("property_payload", JSON.stringify({
      property_title: editor.property_title, property_category: editor.property_category, property_type: editor.property_type,
      property_location: editor.property_location, city: editor.city, locality: editor.locality, area_sqft: editor.area_sqft,
      expected_price: editor.expected_price, bedrooms: editor.bedrooms, bathrooms: editor.bathrooms,
      property_description: editor.property_description, listing_status: editor.listing_status, property_status: editor.property_status,
      property_age_years: editor.property_age_years, ownership_type: editor.ownership_type, property_facing: editor.property_facing,
      amenities: editor.amenities.split(",").map((value) => value.trim()).filter(Boolean), road_access: editor.road_access,
      water_available: editor.water_available === "" ? null : editor.water_available === "true",
      electricity_available: editor.electricity_available === "" ? null : editor.electricity_available === "true",
      is_featured: editor.is_featured, is_verified: editor.is_verified,
      seller: { seller_full_name: editor.seller_full_name, seller_occupation: editor.seller_occupation, mobile_number: editor.seller_phone, email: editor.seller_email, preferred_contact: editor.preferred_contact, ownership_confirmation: editor.ownership_confirmation },
    }));
    formData.append("image_manifest", JSON.stringify(imageManifest));
    newFiles.forEach((file) => formData.append("new_images", file));
    setSavingEdit(true);
    setStatus("");
    try {
      const response = await fetch(`/api/admin/properties/${editor.id}/edit`, { method: "PATCH", body: formData });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Unable to save property changes.");
      closeEditor();
      await loadProperties();
      setStatus(result.image_cleanup_pending ? "Property saved. Some removed images could not yet be cleared from storage." : "Property updated successfully.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to save property changes.");
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <>
      <section className="page-hero">
        <p className="eyebrow">ADMIN REVIEW QUEUE</p>
        <h1>Property Management</h1>
        <p>Review seller submissions, approve listings for public display, or return them with feedback.</p>
      </section>
      <section className="section">
        <div className="admin-toolbar">
          <div className="admin-filters" aria-label="Filter property submissions">
            {(["pending", "approved", "rejected", "all"] as StatusFilter[]).map((value) => (
              <button
                type="button"
                key={value}
                className={filter === value ? "admin-filter active" : "admin-filter"}
                onClick={() => setFilter(value)}
              >
                {value === "all" ? "All" : value[0].toUpperCase() + value.slice(1)}
                <span>{value === "all" ? properties.length : properties.filter((p) => p.approval_status === value).length}</span>
              </button>
            ))}
          </div>
          <button type="button" className="button button-gold" onClick={() => void loadProperties()} disabled={loading}>
            Refresh
          </button>
        </div>
        <div className="property-search" style={{boxShadow:"none",border:"1px solid #e6e1d7",marginBottom:24}}>
          <label>Search<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Title or reference" /></label>
          <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All Categories</option>{Array.from(new Set(properties.map(p=>p.category))).map(value=><option key={value}>{value}</option>)}</select></label>
          <label>Location<input value={location} onChange={e=>setLocation(e.target.value)} placeholder="Locality" /></label>
          <label>Minimum price<input type="number" value={minPrice} onChange={e=>setMinPrice(e.target.value)} /></label>
          <label>Maximum price<input type="number" value={maxPrice} onChange={e=>setMaxPrice(e.target.value)} /></label>
        </div>

        {status && (
          <div className="admin-notice" role="status">
            <span>{status}</span>
            {status.includes("sign-in") || status.includes("session expired")
              ? <Link href="/admin/login">Admin sign in</Link>
              : null}
          </div>
        )}
        {loading ? <p>Loading property submissions...</p> : filteredProperties.length === 0 ? (
          <div className="form-panel admin-empty">
            <h2>{filter === "pending" ? "No properties awaiting review" : "No properties in this view"}</h2>
            <p>New seller submissions will appear here for administrator review.</p>
          </div>
        ) : (
          <div className="admin-property-list">
            {filteredProperties.map((property) => (
              <article className="admin-property-card" key={property.id}>
                <div className="admin-property-heading">
                  <div>
                    <p className="property-type">{property.property_code} · {property.category} / {property.property_type}</p>
                    <h2>{property.title}</h2>
                    <p>{property.location} · {property.area_sqft.toLocaleString()} sq ft</p>
                  </div>
                  <div className="admin-property-heading-actions">
                    <span className={`admin-status ${property.approval_status}`}>{property.approval_status}</span>
                    <button type="button" className="button admin-secondary-button" onClick={()=>void toggleFlag(property,property.is_featured?"unfeature":"feature")}>{property.is_featured?"Unfeature":"Feature"}</button>
                    <button type="button" className="button admin-secondary-button" onClick={()=>void toggleFlag(property,property.is_verified?"unverify":"verify")}>{property.is_verified?"Unverify":"Verify"}</button>
                    <button type="button" className="button admin-secondary-button" onClick={()=>void editProperty(property)}>Edit</button>
                    <button
                      type="button"
                      className="button admin-delete-button"
                      disabled={busyId === property.id}
                      onClick={() => void deleteProperty(property)}
                    >
                      {busyId === property.id ? "Deleting..." : "Delete property"}
                    </button>
                  </div>
                </div>
                <p className="admin-description">{property.description}</p>
                <div className="admin-property-details">
                  <span><strong>Asking price:</strong> ₹{property.expected_price.toLocaleString("en-IN")}</span>
                  {property.bedrooms !== null && <span><strong>Bedrooms:</strong> {property.bedrooms}</span>}
                  {property.bathrooms !== null && <span><strong>Bathrooms:</strong> {property.bathrooms}</span>}
                </div>
                <div className="admin-seller-details">
                  <strong>Seller</strong>
                  <span>{property.seller.full_name}</span>
                  <a href={`tel:${property.seller.phone}`}>{property.seller.phone}</a>
                  {property.seller.email && <a href={`mailto:${property.seller.email}`}>{property.seller.email}</a>}
                </div>
                {property.image_urls.length > 0 && (
                  <div className="admin-property-photos" aria-label="Submitted property photos">
                    {property.image_urls.map((image, index) => (
                      <a href={image} target="_blank" rel="noreferrer" key={image}>
                        <Image src={image} alt={`${property.title} photo ${index + 1}`} width={240} height={176} unoptimized />
                      </a>
                    ))}
                  </div>
                )}
                {property.rejection_feedback && (
                  <p className="admin-rejection-feedback"><strong>Previous feedback:</strong> {property.rejection_feedback}</p>
                )}
                {property.approval_status !== "approved" && (
                  <div className="admin-review-actions">
                    <button
                      type="button"
                      className="button button-gold"
                      disabled={busyId === property.id}
                      onClick={() => void review(property, "approve")}
                    >
                      {busyId === property.id ? "Saving..." : "Approve & Publish"}
                    </button>
                    <div className="admin-reject-control">
                      <input
                        aria-label={`Rejection reason for ${property.property_code}`}
                        placeholder="Reason for rejection"
                        value={feedback[property.id] || ""}
                        onChange={(event) => setFeedback((current) => ({ ...current, [property.id]: event.target.value }))}
                      />
                      <button
                        type="button"
                        className="button admin-reject-button"
                        disabled={busyId === property.id}
                        onClick={() => void review(property, "reject")}
                      >
                        Reject with feedback
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
      {editor && <div className="admin-edit-backdrop">
        <section className="admin-edit-modal" role="dialog" aria-modal="true" aria-labelledby="edit-property-heading">
          <header className="admin-edit-header">
            <div><p className="eyebrow dark">PROPERTY MANAGEMENT</p><h2 id="edit-property-heading">Edit property</h2><p>Update property and seller details. The current listing status is retained unless you change it.</p></div>
            <button type="button" className="admin-edit-close" onClick={closeEditor} disabled={savingEdit} aria-label="Close edit property">×</button>
          </header>
          {status && <p className="admin-edit-status" role="status">{status}</p>}
          <form onSubmit={savePropertyEdit}>
            <div className="admin-edit-grid">
              <h3 className="admin-edit-section">Property details</h3>
              <label className="full">Title<input required maxLength={255} value={editor.property_title} onChange={(event) => updateEditor("property_title", event.target.value)} /></label>
              <label>Category<input required maxLength={80} value={editor.property_category} onChange={(event) => updateEditor("property_category", event.target.value)} /></label>
              <label>Property type<input required maxLength={80} value={editor.property_type} onChange={(event) => updateEditor("property_type", event.target.value)} /></label>
              <label className="full">Location<input required maxLength={255} value={editor.property_location} onChange={(event) => updateEditor("property_location", event.target.value)} /></label>
              <label>City<input required maxLength={120} value={editor.city} onChange={(event) => updateEditor("city", event.target.value)} /></label>
              <label>Locality<input maxLength={120} value={editor.locality} onChange={(event) => updateEditor("locality", event.target.value)} /></label>
              <label>Area (sq ft)<input required type="number" min="1" step="0.01" value={editor.area_sqft} onChange={(event) => updateEditor("area_sqft", event.target.value)} /></label>
              <label>Expected price<input required type="number" min="1" step="0.01" value={editor.expected_price} onChange={(event) => updateEditor("expected_price", event.target.value)} /></label>
              <label>Bedrooms<input type="number" min="0" step="1" value={editor.bedrooms} onChange={(event) => updateEditor("bedrooms", event.target.value)} /></label>
              <label>Bathrooms<input type="number" min="0" step="1" value={editor.bathrooms} onChange={(event) => updateEditor("bathrooms", event.target.value)} /></label>
              <label>Property age (years)<input type="number" min="0" max="200" step="1" value={editor.property_age_years} onChange={(event) => updateEditor("property_age_years", event.target.value)} /></label>
              <label>Ownership type<select value={editor.ownership_type} onChange={(event) => updateEditor("ownership_type", event.target.value)}><option value="">Not specified</option><option>Freehold</option><option>Leasehold</option><option>Joint Ownership</option><option>Other</option></select></label>
              <label>Property facing<select value={editor.property_facing} onChange={(event) => updateEditor("property_facing", event.target.value)}><option value="">Not specified</option>{["North", "South", "East", "West", "North-East", "North-West", "South-East", "South-West"].map((direction) => <option key={direction}>{direction}</option>)}</select></label>
              <label>Availability<select value={editor.property_status} onChange={(event) => updateEditor("property_status", event.target.value)}><option value="available">Available</option><option value="under_offer">Under Offer</option><option value="sold">Sold</option><option value="rented">Rented</option></select></label>
              <label>Listing status<select value={editor.listing_status} onChange={(event) => updateEditor("listing_status", event.target.value as PropertyApprovalStatus)}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="draft">Draft</option><option value="archived">Archived</option></select></label>
              <label>Road access<input maxLength={200} value={editor.road_access} onChange={(event) => updateEditor("road_access", event.target.value)} /></label>
              <label>Water availability<select value={editor.water_available} onChange={(event) => updateEditor("water_available", event.target.value as PropertyEditor["water_available"])}><option value="">Not specified</option><option value="true">Available</option><option value="false">Not available</option></select></label>
              <label>Electricity availability<select value={editor.electricity_available} onChange={(event) => updateEditor("electricity_available", event.target.value as PropertyEditor["electricity_available"])}><option value="">Not specified</option><option value="true">Available</option><option value="false">Not available</option></select></label>
              <label className="full">Amenities and facilities<input placeholder="Balcony, Garden, Security" value={editor.amenities} onChange={(event) => updateEditor("amenities", event.target.value)} /></label>
              <label className="full">Description<textarea required maxLength={12000} value={editor.property_description} onChange={(event) => updateEditor("property_description", event.target.value)} /></label>
              <div className="admin-edit-flags full"><label><input type="checkbox" checked={editor.is_featured} onChange={(event) => updateEditor("is_featured", event.target.checked)} /> Featured</label><label><input type="checkbox" checked={editor.is_verified} onChange={(event) => updateEditor("is_verified", event.target.checked)} /> Verified</label></div>

              <h3 className="admin-edit-section">Seller information</h3>
              <label>Seller name<input required maxLength={160} value={editor.seller_full_name} onChange={(event) => updateSellerEditor("seller_full_name", event.target.value)} /></label>
              <label>Seller occupation<input maxLength={120} value={editor.seller_occupation} onChange={(event) => updateSellerEditor("seller_occupation", event.target.value)} /></label>
              <label>Mobile number<input required type="tel" value={editor.seller_phone} onChange={(event) => updateSellerEditor("seller_phone", event.target.value)} /></label>
              <label>Email<input required type="email" value={editor.seller_email} onChange={(event) => updateSellerEditor("seller_email", event.target.value)} /></label>
              <label>Preferred contact<select value={editor.preferred_contact} onChange={(event) => updateSellerEditor("preferred_contact", event.target.value)}><option>Phone</option><option>WhatsApp</option><option>Email</option></select></label>
              <label className="admin-ownership-confirmation"><input required type="checkbox" checked={editor.ownership_confirmation} onChange={(event) => updateSellerEditor("ownership_confirmation", event.target.checked)} /> Ownership confirmation remains recorded</label>

              <h3 className="admin-edit-section">Property images</h3>
              <label className="full">Add images (maximum five total)<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={editor.images.length >= 5} onChange={addEditImages} /></label>
              <p className="admin-image-count full" aria-live="polite">{editor.images.length} of 5 images · exactly one primary image is required</p>
              <div className="admin-edit-images full">
                {editor.images.map((image, index) => <article className={`admin-edit-image ${image.is_primary ? "is-primary" : ""}`} key={image.kind === "existing" ? image.id : `${image.file.name}-${index}`}>
                  <Image src={image.image_url} alt={`Property photo ${index + 1}`} width={220} height={150} unoptimized />
                  <label><input type="radio" name="edit-primary-image" checked={image.is_primary} onChange={() => setPrimaryImage(index)} /> Primary</label>
                  <div><button type="button" className="button admin-secondary-button" disabled={index === 0} onClick={() => moveEditImage(index, -1)}>Move up</button><button type="button" className="button admin-secondary-button" disabled={index === editor.images.length - 1} onClick={() => moveEditImage(index, 1)}>Move down</button></div>
                  <button type="button" className="admin-image-remove" onClick={() => removeEditImage(index)}>Remove image</button>
                </article>)}
              </div>
            </div>
            <div className="admin-edit-actions"><button type="button" className="button admin-secondary-button" onClick={closeEditor} disabled={savingEdit}>Cancel</button><button type="submit" className="button button-gold" disabled={savingEdit}>{savingEdit ? "Saving changes..." : "Save property changes"}</button></div>
          </form>
        </section>
      </div>}
    </>
  );
}
