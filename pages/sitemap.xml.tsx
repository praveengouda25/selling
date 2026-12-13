import { GetServerSideProps } from "next";
import { db, configured } from "../lib/supabase";
function SiteMap(){return null;}
const escapeXml=(value:string)=>value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
export const getServerSideProps:GetServerSideProps=async({res})=>{
  const paths=["","about","properties","sell-property","services","our-approach","contact","privacy-policy","terms-and-conditions"];
  const domain=process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/,"");
  if(!domain){res.statusCode=503;res.setHeader("Content-Type","text/plain; charset=utf-8");res.end("Set NEXT_PUBLIC_SITE_URL to your canonical domain.");return{props:{}};}
  let slugs:string[]=[];
  if(configured())try{const rows=await db<any[]>("properties","?select=property_slug&listing_status=eq.approved&order=created_at.desc&limit=1000");slugs=rows.map(row=>row.property_slug);}catch{/* Keep the base sitemap available if Supabase is temporarily unavailable. */}
  const urls=[...paths.map(path=>`${domain}/${path}`),...slugs.map(slug=>`${domain}/properties/${encodeURIComponent(slug)}`)];
  res.setHeader("Content-Type","application/xml; charset=utf-8");
  res.setHeader("Cache-Control","public, s-maxage=300, stale-while-revalidate=900");
  res.write(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url=>`<url><loc>${escapeXml(url)}</loc></url>`).join("")}</urlset>`);res.end();return{props:{}};
};
export default SiteMap;
