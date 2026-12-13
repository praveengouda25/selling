import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, rateLimited } from "../../../lib/supabase";

type ChatInput = { role: "user" | "assistant"; content: string };
type Action = { href: string; label: string };

function localAnswer(question: string): { reply: string; action: Action } | null {
  const q = question.toLowerCase();
  if (/sell|submit|list my|add property/.test(q)) return { reply: "You can submit your property using the Add Property form. Share the property details, seller contact preferences and 1–5 clear photos. Our team reviews submissions before publication.", action: { href: "/sell-property", label: "Submit a property" } };
  if (/contact|phone|call|team|speak|talk/.test(q)) return { reply: "Our V9 Properties team can help with property inquiries, viewings and seller submissions. Send us a message through the contact page and include the property reference if you have one.", action: { href: "/contact", label: "Contact the team" } };
  if (/legal|lawyer|legal assistance|documentation/.test(q)) return { reply: "We can connect customers with property guidance and legal assistance through our legal adviser. Property documents and legal outcomes should be independently reviewed by a qualified professional.", action: { href: "/contact", label: "Ask about legal assistance" } };
  if (/verify|verified|approval|approved/.test(q)) return { reply: "Submitted listings are reviewed by the V9 Properties team before they are approved for public display. A verification label reflects the listing review status; buyers should still complete their own document checks.", action: { href: "/properties", label: "Browse published properties" } };
  if (/view|inquir|visit|see the property/.test(q)) return { reply: "Open a property listing and use its inquiry option to ask about availability or arrange a viewing. Include the property link and your preferred contact method so the team can follow up.", action: { href: "/properties", label: "Browse properties" } };
  if (/price|cost|budget|rate/.test(q)) return { reply: "Prices depend on property type, location, size and current availability. Browse the published listings and contact our team about a specific property for current details.", action: { href: "/properties", label: "View property listings" } };
  if (/location|where|area|localit|mysuru/.test(q)) return { reply: "V9 Properties assists customers looking for real estate in Mysuru, including residential, commercial and land opportunities. Use the location filters on the listings page to explore currently published properties.", action: { href: "/properties", label: "Search by location" } };
  if (/residential|house|home|apartment|villa/.test(q)) return { reply: "We assist with residential property searches, including houses, apartments, villas and residential plots in Mysuru. Availability changes as listings are reviewed and updated.", action: { href: "/properties", label: "Explore residential listings" } };
  if (/commercial|shop|office/.test(q)) return { reply: "V9 Properties can help you explore commercial property opportunities in Mysuru. Contact our team with your preferred area, use and budget to discuss suitable current listings.", action: { href: "/properties", label: "Explore properties" } };
  if (/plot|land|agricultur/.test(q)) return { reply: "We assist customers searching for residential plots and land, including agricultural land listings when available. Please confirm zoning, title and permitted use with qualified professionals before purchase.", action: { href: "/properties", label: "Browse plots and land" } };
  if (/buyer|seller|help|service/.test(q)) return { reply: "V9 Properties supports buyers and sellers with property discovery, listing assistance, inquiries, viewing coordination and professional guidance throughout the process.", action: { href: "/about", label: "Learn about V9 Properties" } };
  return null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();
  if (await rateLimited(req, 12)) return res.status(429).json({ detail: "Please wait before sending another message." });
  const messages = req.body?.messages;
  if (!Array.isArray(messages) || !messages.length || messages.length > 12 || messages.some((x: any) => !["user", "assistant"].includes(x?.role) || typeof x?.content !== "string" || x.content.length > 1200) || messages[messages.length - 1].role !== "user") return res.status(422).json({ detail: "Send a valid conversation with up to 12 messages." });
  const latest = (messages[messages.length - 1] as ChatInput).content.trim();
  const local = localAnswer(latest);
  let listings: any[] = [];
  let listingsAvailable = false;
  if (configured() && /available|listing|property|properties|residential|commercial|plot|land|price|location|mysuru/i.test(latest)) {
    try {
      listings = await db<any[]>("properties", "?select=property_title,property_slug,property_category,property_type,property_location,expected_price,area_sqft,bedrooms,bathrooms&listing_status=eq.approved&property_status=eq.available&order=is_featured.desc,created_at.desc&limit=4");
      listingsAvailable = true;
    }
    catch { /* The assistant can still answer general questions without listing context. */ }
  }
  const listingContext = listings.length
    ? `Current approved listings from the database (INR): ${listings.map((p) => `${p.property_title} | ${p.property_category}/${p.property_type} | ${p.property_location} | ₹${Number(p.expected_price).toLocaleString("en-IN")} | ${p.area_sqft} sq ft | /properties/${encodeURIComponent(p.property_slug)}`).join("\n")}`
    : "There are no approved listings to show right now, or the listing service could not be reached. Never invent a property, price, or availability.";
  if (local && !process.env.OPENAI_API_KEY) {
    const wantsLiveListings = /available|listing|property|properties|residential|commercial|plot|land|price|location|mysuru/i.test(latest);
    if (wantsLiveListings && listings.length) {
      const details = listings.map((item) => `• ${item.property_title} — ${item.property_location}, ₹${Number(item.expected_price).toLocaleString("en-IN")}, ${Number(item.area_sqft).toLocaleString("en-IN")} sq ft`).join("\n");
      return res.status(200).json({ reply: `Here are current approved and available properties from V9 Properties:\n${details}\n\nContact our team about a viewing or availability.`, action: { href: "/properties", label: "View property listings" } });
    }
    if (wantsLiveListings && listingsAvailable && !listings.length) return res.status(200).json({ reply: "There are no approved and available listings to show right now. Check again soon or contact our team about your requirements.", action: { href: "/contact", label: "Contact the team" } });
    return res.status(200).json({ ...local });
  }
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(200).json({ reply: "I can help with property searches, submissions and inquiries. For current listings, please browse the properties page or contact our team.", action: { href: "/properties", label: "Browse properties" } });
  try {
    const response = await fetch("https://api.openai.com/v1/responses", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-4o-mini", store: false, max_output_tokens: 350, instructions: `You are V9 Properties' concise real-estate assistant for Mysuru, India. Answer customer questions about residential, commercial, plots, agricultural land, prices, locations, property submissions, contact, verification, viewing, legal assistance, and buyer/seller support. Never invent live listings, prices, approvals, legal or financial guarantees. Use this current database context only for live listing facts:\n${listingContext}\nDirect users to Properties or Contact as helpful. Do not request passwords, payment details, or identity documents.`, input: messages.map((x: ChatInput) => ({ role: x.role, content: x.content.trim() })) }) });
    const result = await response.json();
    if (!response.ok) return res.status(502).json({ detail: "The assistant is temporarily unavailable." });
    const reply = result.output?.flatMap((item: any) => item.content || []).find((item: any) => item.type === "output_text")?.text;
    if (!reply) return res.status(502).json({ detail: "The assistant returned an empty response." });
    return res.status(200).json({ reply, action: local?.action || { href: /sell|submit/i.test(latest) ? "/sell-property" : /contact|team/i.test(latest) ? "/contact" : "/properties", label: /sell|submit/i.test(latest) ? "Submit a property" : /contact|team/i.test(latest) ? "Contact the team" : "Browse properties" } });
  } catch { return res.status(502).json({ detail: "The assistant is temporarily unavailable." }); }
}
