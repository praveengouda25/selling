export type PropertyApprovalStatus = "pending" | "approved" | "rejected" | "draft" | "archived";
export type PropertyAvailability = "available" | "under_offer" | "sold" | "rented";
export type PropertyFacing = "North" | "South" | "East" | "West" | "North-East" | "North-West" | "South-East" | "South-West";

export interface PropertyRow {
  id: string;
  property_reference: string;
  property_title: string;
  property_slug: string;
  property_category: string;
  category_id: string | null;
  property_type: string;
  property_location: string;
  location_id: string | null;
  city: string;
  locality: string | null;
  area_sqft: number;
  expected_price: number;
  bedrooms: number | null;
  bathrooms: number | null;
  property_description: string;
  property_status: PropertyAvailability;
  listing_status: PropertyApprovalStatus;
  rejection_reason: string | null;
  is_featured: boolean;
  is_verified: boolean;
  seller_user_id: string | null;
  property_age_years: number | null;
  ownership_type: string | null;
  property_facing: PropertyFacing | null;
  amenities: string[];
  road_access: string | null;
  water_available: boolean | null;
  electricity_available: boolean | null;
  created_at: string;
  updated_at: string;
}

export interface SellerRow {
  id: string;
  property_id: string;
  user_id: string | null;
  seller_full_name: string;
  mobile_number: string;
  email: string;
  seller_occupation: string | null;
  preferred_contact: "Phone" | "WhatsApp" | "Email";
  ownership_confirmation: boolean;
  terms_confirmation: boolean;
  created_at: string;
}

export interface PropertyImageRow {
  id: string;
  property_id: string;
  image_url: string;
  storage_path: string;
  is_primary: boolean;
  display_order: number;
  created_at: string;
}
