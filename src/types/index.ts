import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'ngo_admin' | 'donor' | 'volunteer' | 'shelter';
export type PublicUserRole = 'donor' | 'volunteer' | 'shelter';
export type ItemType = 'BLANKET' | 'JACKET';
export type ItemCondition = 'NEW' | 'GOOD';
export type UrgencyLevel = 'NORMAL' | 'HIGH' | 'CRITICAL';

export type DonationStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'PICKUP_ASSIGNED'
  | 'PICKED_UP'
  | 'COLLECTED'
  | 'CANCELLED';

export type TaskType = 'PICKUP' | 'DELIVERY';

export type TaskStatus =
  | 'AVAILABLE'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'IN_PROGRESS'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type RequestStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'REJECTED'
  | 'DELIVERY_ASSIGNED'
  | 'IN_TRANSIT'
  | 'AWAITING_CONFIRMATION'
  | 'DISCREPANCY'
  | 'COMPLETED'
  | 'CANCELLED';

export type DistributionStatus =
  | 'ALLOCATED'
  | 'IN_TRANSIT'
  | 'AWAITING_CONFIRMATION'
  | 'DISCREPANCY'
  | 'COMPLETED'
  | 'CANCELLED';

export type InventoryTransactionType =
  | 'DONATION_RECEIVED'
  | 'STOCK_RESERVED'
  | 'RESERVATION_RELEASED'
  | 'DELIVERY_DISPATCHED'
  | 'DELIVERY_CONFIRMED'
  | 'STOCK_RETURNED'
  | 'STOCK_LOST';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  shelterName: string;
  shelterAddress: string;
  isActive: boolean;
  // Role-specific optional profile metadata
  donorCategory?: string;
  organizationName?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  volunteerPreference?: string;
  transportation?: string;
  availability?: string;
  shelterCategory?: string;
  contactPerson?: string;
  beneficiaryCount?: number;
  additionalInfo?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface InventoryItem {
  itemType: ItemType;
  warehouseQuantity: number;
  reservedQuantity: number;
  inTransitQuantity: number;
  distributedQuantity: number;
  lostQuantity: number;
  updatedAt: Timestamp | null;
}

export interface InventoryTransaction {
  operationKey: string;
  itemType: ItemType;
  transactionType: InventoryTransactionType;
  warehouseDelta: number;
  reservedDelta: number;
  inTransitDelta: number;
  distributedDelta: number;
  lostDelta: number;
  referenceType: string;
  referenceId: string;
  note: string;
  performedByUid: string;
  performedByName: string;
  createdAt: Timestamp | null;
}

export interface Donation {
  donationId: string;
  donorId: string;
  donorName: string;
  itemType: ItemType;
  submittedQuantity: number;
  collectedQuantity: number;
  condition: ItemCondition;
  pickupArea: string;
  pickupAddress: string;
  contactPhone: string;
  preferredPickupDate: string;
  notes: string;
  // Extended descriptive metadata (optional for backward compatibility)
  blanketType?: string;
  jacketSize?: string;
  contactPersonName?: string;
  houseNumber?: string;
  streetArea?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  preferredPickupTime?: string;
  pickupInstructions?: string;
  cleanConfirmed?: boolean;
  status: DonationStatus;
  rejectionReason: string;
  assignedVolunteerId: string;
  assignedVolunteerName: string;
  taskId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  collectedAt?: Timestamp | null;
}

export interface ShelterRequest {
  requestId: string;
  shelterId: string;
  shelterName: string;
  itemType: ItemType;
  requestedQuantity: number;
  approvedQuantity: number;
  receivedQuantity: number;
  urgency: UrgencyLevel;
  deliveryArea: string;
  deliveryAddress: string;
  notes: string;
  // Extended metadata
  beneficiaryCount?: number;
  beneficiaryCategory?: string;
  requiredByDate?: string;
  contactPerson?: string;
  contactPhone?: string;
  reason?: string;
  criticalExplanation?: string;
  deliveryInstructions?: string;
  approvalNotes?: string;
  status: RequestStatus;
  rejectionReason: string;
  assignedVolunteerId: string;
  assignedVolunteerName: string;
  taskId: string;
  distributionId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface VolunteerTask {
  taskId: string;
  taskType: TaskType;
  volunteerId: string;
  volunteerName: string;
  donationId: string;
  shelterRequestId: string;
  distributionId: string;
  itemType: ItemType;
  assignedQuantity: number;
  actualQuantity: number;
  pickupArea: string;
  destinationArea: string;
  pickupAddress: string;
  destinationAddress: string;
  contactPhone: string;
  counterpartyName: string;
  status: TaskStatus;
  issueReason: string;
  // Extended task metadata
  issueCategory?: string;
  assignmentInstructions?: string;
  collectionCondition?: string;
  pickupNotes?: string;
  handoverNotes?: string;
  receiverName?: string;
  deliveryNotes?: string;
  quantityDiffReason?: string;
  assignedAt?: Timestamp | null;
  startedAt?: Timestamp | null;
  completedAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Distribution {
  distributionId: string;
  shelterRequestId: string;
  volunteerTaskId: string;
  shelterId: string;
  shelterName: string;
  volunteerId: string;
  volunteerName: string;
  itemType: ItemType;
  allocatedQuantity: number;
  dispatchedQuantity: number;
  receivedQuantity: number;
  returnedQuantity: number;
  lostQuantity: number;
  status: DistributionStatus;
  deliveryNotes: string;
  confirmationNotes: string;
  receiverName?: string;
  receivedCondition?: string;
  discrepancyReason?: string;
  dispatchedAt?: Timestamp | null;
  deliveredAt?: Timestamp | null;
  confirmedAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface NotificationItem {
  notificationId: string;
  userId: string;
  title: string;
  message: string;
  notificationType: string;
  referenceId: string;
  isRead: boolean;
  createdAt: Timestamp | null;
}

export interface ActivityLog {
  logId: string;
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  createdAt: Timestamp | null;
}

export interface PlatformStats {
  totalDonations: number;
  availableStock: number;
  distributedItems: number;
  completedDeliveries: number;
  blanketsDonated?: number;
  jacketsDonated?: number;
  sheltersSupported?: number;
  updatedAt: Timestamp | null;
}

export interface ActorIdentity {
  uid: string;
  fullName: string;
  role: UserRole;
  phone?: string;
  city?: string;
  shelterName?: string;
  shelterAddress?: string;
  contactPerson?: string;
  isPreviewActor?: boolean;
}
