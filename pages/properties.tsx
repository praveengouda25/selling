import Link from "next/link";
import { useEffect, useState } from "react";
import { MdLocationOn, MdArrowForward } from "react-icons/md";

type Property = { property_code:string;slug:string;title:string;property_type:string;location:string;area_sqft:number;category:string;image_urls:string[] };
type CatalogOption={id:string;name:string};
const pageSize = 12;

export default function Properties() {
  const [properties,setProperties]=useState<Property[]>([]);
  const [loading,setLoading]=useState(true);
  const [category,setCategory]=useState("All Categories");
  const [location,setLocation]=useState("All Mysuru Locations");
  const [type,setType]=useState("All Types");
  const [sort,setSort]=useState("Newest");
  const [search,setSearch]=useState("");
  const [minPrice,setMinPrice]=useState("");
  const [maxPrice,setMaxPrice]=useState("");
  const [minArea,setMinArea]=useState("");
  const [page,setPage]=useState(1);
  const [total,setTotal]=useState(0);
  const [error,setError]=useState("");
  const [categories,setCategories]=useState<CatalogOption[]>([]);
  const [locations,setLocations]=useState<CatalogOption[]>([]);

  useEffect(()=>{fetch("/api/catalog/categories").then(r=>r.ok?r.json():[]).then(setCategories).catch(()=>undefined);fetch("/api/catalog/locations").then(r=>r.ok?r.json():[]).then(setLocations).catch(()=>undefined)},[]);

  useEffect(()=>{
    let active=true;
    setLoading(true);
    const params=new URLSearchParams({page:String(page),limit:String(pageSize),sort:sort==="Area: Low to High"?"area_asc":sort==="Area: High to Low"?"area_desc":sort==="Price: Low to High"?"price_asc":sort==="Price: High to Low"?"price_desc":"newest"});
    if(category!=="All Categories")params.set("category",category);
    if(location!=="All Mysuru Locations")params.set("location",location);
    if(type!=="All Types")params.set("type",type);
    if(search.trim())params.set("search",search.trim());
    if(minPrice)params.set("min_price",minPrice);
    if(maxPrice)params.set("max_price",maxPrice);
    if(minArea)params.set("min_area",minArea);
    fetch(`/api/properties?${params}`).then(async r=>{if(!r.ok)throw new Error("Listings are temporarily unavailable.");if(active)setTotal(Number(r.headers.get("x-total-count"))||0);return r.json()}).then(rows=>{if(active){setProperties(rows);setError("")}}).finally(()=>{if(active)setLoading(false)}).catch(()=>{if(active){setError("Listings are temporarily unavailable. Please try again shortly.");setLoading(false)}});
    return ()=>{active=false};
  },[category,location,type,search,minPrice,maxPrice,minArea,sort,page]);

  function resetPage(setter: (value:string)=>void) { return (event:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>{setter(event.target.value);setPage(1)}; }
  return <>
    <section className="page-hero"><p className="eyebrow">APPROVED LISTINGS · MYSURU</p><h1>Properties in Mysuru</h1><p>Explore approved properties across Mysuru and nearby approved localities.</p></section>
    <section className="section"><div className="property-search" style={{boxShadow:"none",border:"1px solid #e6e1d7",marginBottom:36}}>
      <label>Search<input value={search} onChange={resetPage(setSearch)} placeholder="Title or locality" /></label>
      <label>Category<select value={category} onChange={resetPage(setCategory)}><option>All Categories</option>{(categories.length?categories.map(x=>x.name):["Residential","Commercial","Plots","Agricultural Land"]).map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Type<select value={type} onChange={resetPage(setType)}><option>All Types</option><option>House</option><option>Apartment</option><option>Villa</option><option>Plot</option><option>Land</option></select></label>
      <label>Location<select value={location} onChange={resetPage(setLocation)}><option>All Mysuru Locations</option>{(locations.length?locations.map(x=>x.name):["Bogadi","Hebbal","Vijayanagar","JP Nagar"]).map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Min Price<input type="number" value={minPrice} onChange={resetPage(setMinPrice)} /></label>
      <label>Max Price<input type="number" value={maxPrice} onChange={resetPage(setMaxPrice)} /></label>
      <label>Min Area<input type="number" value={minArea} onChange={resetPage(setMinArea)} placeholder="sq ft" /></label>
      <label>Sort<select value={sort} onChange={resetPage(setSort)}><option>Newest</option><option>Area: Low to High</option><option>Area: High to Low</option><option>Price: Low to High</option><option>Price: High to Low</option></select></label>
    </div>
    {loading?<p>Loading approved properties…</p>:properties.length===0?<div className="form-panel"><h2>{error?"Listings unavailable":"No approved properties found"}</h2><p>{error||"New listings will appear here after an administrator approves them."}</p></div>:<>
      <div className="property-grid">{properties.map(p=><article className="property-card" key={p.property_code}><div className="property-image" style={{backgroundImage:`url("${p.image_urls?.[0] || "/real3.webp"}")`}}>{p.image_urls?.length>1&&<span>{p.image_urls.length} photos</span>}</div><div className="property-body"><p className="property-type">{p.property_type}</p><h3>{p.title}</h3><p className="property-location"><MdLocationOn /> {p.location.toLowerCase().includes("mysuru") ? p.location : `${p.location}, Mysuru`}</p><div className="property-meta"><span>{p.area_sqft} sq ft</span><span>{p.property_code}</span></div><Link href={`/properties/${p.slug || p.property_code.toLowerCase()}`} className="card-link">View Property <MdArrowForward /></Link></div></article>)}</div>
      <div className="admin-toolbar" style={{marginTop:28}}><button type="button" className="button admin-secondary-button" disabled={page<=1} onClick={()=>setPage(v=>Math.max(1,v-1))}>Previous</button><span>Page {page} of {Math.max(1,Math.ceil(total/pageSize))}</span><button type="button" className="button button-gold" disabled={page*pageSize>=total} onClick={()=>setPage(v=>v+1)}>Next</button></div>
    </>}
    </section>
  </>;
}
