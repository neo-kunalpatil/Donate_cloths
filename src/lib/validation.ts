// Reusable validation helpers and dropdown option lists for Blanket Run forms

export const DONOR_CATEGORIES = [
  'Individual',
  'Family',
  'Community Group',
  'Company / Corporate',
  'School / College',
  'Other',
] as const;

export const VOLUNTEER_PREFERENCES = [
  'Donation Pickup',
  'Shelter Delivery',
  'Both Pickup and Delivery',
] as const;

export const VOLUNTEER_TRANSPORT = [
  'Walking',
  'Bicycle',
  'Two-wheeler',
  'Car',
  'Other',
] as const;

export const VOLUNTEER_AVAILABILITY = [
  'Weekdays',
  'Weekends',
  'Both',
  'Flexible',
] as const;

export const SHELTER_CATEGORIES = [
  'Homeless Shelter',
  'Orphanage',
  'Old Age Home',
  'Community Shelter',
  'Temporary Relief Camp',
  'NGO Care Center',
  'Other',
] as const;

export const BLANKET_TYPES = [
  'Single Blanket',
  'Double Blanket',
  'Woollen Blanket',
  'Fleece Blanket',
  'Quilt / Comforter',
  'Other',
] as const;

export const JACKET_SIZES = [
  'Kids',
  'Small',
  'Medium',
  'Large',
  'Extra Large',
  'Mixed Sizes',
] as const;

export const PICKUP_TIME_SLOTS = [
  'Morning (8 AM – 12 PM)',
  'Afternoon (12 PM – 4 PM)',
  'Evening (4 PM – 8 PM)',
  'Anytime',
] as const;

export const BENEFICIARY_CATEGORIES = [
  'Children',
  'Adults',
  'Elderly',
  'Homeless Individuals',
  'Families',
  'Mixed Group',
] as const;

export const COLLECTION_CONDITIONS = [
  'New / Sealed',
  'Good / Gently Used',
  'Fair (Usable)',
  'Mixed Condition',
] as const;

export const ISSUE_CATEGORIES = [
  'Donor Unavailable',
  'Incorrect Address',
  'Items Unavailable',
  'Items Damaged',
  'Transportation Problem',
  'Shelter Unavailable',
  'Quantity Mismatch',
  'Other',
] as const;

export const DONATION_REJECTION_REASONS = [
  'Items damaged or unsuitable',
  'Incomplete pickup details',
  'Outside service area',
  'Duplicate submission',
  'Unable to reach donor',
  'Other',
] as const;

export const REQUEST_REJECTION_REASONS = [
  'Insufficient inventory available',
  'Incomplete shelter verification',
  'Duplicate request',
  'Outside current service area',
  'Priority allocated to critical need',
  'Other',
] as const;

export const CANCELLATION_REASONS = [
  'Operational / logistics constraint',
  'Requested by donor or shelter',
  'Unable to contact counterparty',
  'Duplicate entry',
  'Data error',
  'Other',
] as const;

export const RECEIVED_CONDITIONS = [
  'Excellent / New',
  'Good / Clean',
  'Fair (Some Wear)',
  'Partially Damaged',
] as const;

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidPinCode(pin: string): boolean {
  return /^\d{6}$/.test(pin.trim());
}

export function isPositiveInt(val: string | number): boolean {
  const num = Number(val);
  return Number.isInteger(num) && num > 0;
}

export function todayIso(): string {
  return new Date().toISOString().split('T')[0];
}
